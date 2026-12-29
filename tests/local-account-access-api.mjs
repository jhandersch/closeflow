import { localFixtures } from "./local-fixtures.mjs";
// Local-only end-to-end test. Requires a local Next.js production build.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

if (process.env.CLOSEFLOW_LOCAL_ACCESS_API_TEST !== "1") throw new Error("Local test opt-in required.");
process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
  || !publicKey || !serviceKey) throw new Error("Local Supabase configuration required.");
const port = 3002;
const reservation = createServer();
await new Promise((resolve, reject) => reservation.once("error", reject).listen(port, "127.0.0.1", resolve));
await new Promise(resolve => reservation.close(resolve));
const actorEmail = `closeflow-access-admin-${randomUUID()}@example.invalid`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
  windowsHide: true, stdio: "ignore",
  env: { ...process.env, CLOSEFLOW_ADMIN_EMAILS: actorEmail, MAINTENANCE_MODE: "false", NEXT_TELEMETRY_DISABLED: "1" },
});
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, serviceKey, options);
const users = [];
let workspaceId;
let filePath;
const extraWorkspaces = [];
const db = new pg.Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
const endpoint = `http://127.0.0.1:${port}`;
async function createUser(email) {
  const password = `Cf_${randomUUID()}_R8!`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  users.push(created.data.user.id);
  const client = createClient(url, publicKey, options);
  const login = await client.auth.signInWithPassword({ email, password });
  assert.ifError(login.error);
  return { id: created.data.user.id, email, password, client, token: login.data.session.access_token };
}
function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.toUpperCase()].map(c => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g).map(chunk => parseInt(chunk, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  const offset = hash.at(-1) & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
async function call(path, token, body) {
  return fetch(endpoint + path, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json",
      ...(workspaceId ? { "x-closeflow-workspace-id": workspaceId } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
try {
  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw new Error("Local Next.js server exited.");
    try { await fetch(endpoint + "/login"); ready = true; break; } catch { await delay(500); }
  }
  if (!ready) throw new Error("Local Next.js server did not start.");
  const actor = await createUser(actorEmail);
  const target = await createUser(`closeflow-access-user-${randomUUID()}@example.invalid`);
  const aal1 = actor.token;
  const enrollment = await actor.client.auth.mfa.enroll({ factorType: "totp" });
  assert.ifError(enrollment.error);
  const challenge = await actor.client.auth.mfa.challenge({ factorId: enrollment.data.id });
  assert.ifError(challenge.error);
  const verified = await actor.client.auth.mfa.verify({
    factorId: enrollment.data.id, challengeId: challenge.data.id, code: totp(enrollment.data.totp.secret),
  });
  assert.ifError(verified.error);
  const aal2 = verified.data.access_token;
  const workspace = await localFixtures.from("workspaces").insert({ name: "LOCAL access API", owner_id: actor.id, plan: "free" }).select("id").single();
  assert.ifError(workspace.error);
  workspaceId = workspace.data.id;
  const members = await localFixtures.from("workspace_members").upsert([
    { workspace_id: workspaceId, user_id: actor.id, role: "owner" },
    { workspace_id: workspaceId, user_id: target.id, role: "member" },
  ]);
  assert.ifError(members.error);
  const lead = await localFixtures.from("leads").insert({ workspace_id: workspaceId, user_id: actor.id, name: "LOCAL access fixture", status: "new" }).select("id").single();
  assert.ifError(lead.error);
  filePath = `${workspaceId}/local-access-fixture.txt`;
  const uploaded = await target.client.storage.from("closeflow-files").upload(filePath, Buffer.from("local access fixture"), { contentType: "text/plain" });
  assert.ifError(uploaded.error);
  const file = await target.client.storage.from("closeflow-files").download(filePath);
  assert.ifError(file.error);
  const suspend = { user_id: target.id, suspended: true, reason: "offboarding" };
  for (const path of ["/api/admin/overview", "/api/admin/users"]) {
    assert.equal((await call(path, aal1)).status, 403, `${path} requires MFA`);
    assert.equal((await call(path, target.token)).status, 403, `${path} requires platform admin`);
    assert.equal((await call(path, aal2)).status, 200, `${path} permits platform admin with MFA`);
  }
  assert.equal((await call("/api/admin/account-access", aal1, suspend)).status, 403);
  assert.equal((await call("/api/admin/account-access", target.token, suspend)).status, 403);
  assert.equal((await call("/api/admin/account-access", aal2, { ...suspend, user_id: actor.id })).status, 403);
  assert.equal((await call("/api/leads", target.token)).status, 200);
  const activeRpc = await target.client.rpc("has_active_auth_session");
  assert.ifError(activeRpc.error);
  assert.equal(activeRpc.data, true);
  // An unsupported synthetic provider stays pending without calling an external service.
  const integration = await admin.rpc("save_user_integration", { p_user: target.id, p_provider: "slack", p_credentials: "synthetic", p_label: null, p_scopes: [] });
  assert.ifError(integration.error);
  assert.ok((await admin.from("user_integrations").select("user_id")).error, "direct service table access is denied");
  const status = await admin.rpc("list_user_integrations", { p_user: target.id });
  assert.ifError(status.error);
  assert.deepEqual(Object.keys(status.data[0]).sort(), ["account_label", "provider", "scopes"]);
  const suspended = await call("/api/admin/account-access", aal2, suspend);
  assert.equal(suspended.status, 200);
  const suspensionResult = await suspended.json();
  assert.equal(suspensionResult.integration_cleanup, "pending");
  assert.equal(suspensionResult.auth_suspension, "complete");
  const suspendedLogin = createClient(url, publicKey, options);
  assert.ok((await suspendedLogin.auth.signInWithPassword({ email: target.email, password: target.password })).error,
    "Auth must reject a new login during suspension");
  const blockedWrite = await admin.rpc("save_user_integration", { p_user: target.id, p_provider: "slack", p_credentials: "synthetic", p_label: "blocked", p_scopes: [] });
  assert.ok(blockedWrite.error, "suspended integration writes must be rejected");
  assert.ok((await admin.rpc("read_user_integration", { p_user: target.id, p_provider: "slack", p_for_revocation: false })).error);
  assert.ifError((await admin.rpc("read_user_integration", { p_user: target.id, p_provider: "slack", p_for_revocation: true })).error);
  assert.equal((await call("/api/admin/account-access", aal2, { user_id: target.id, suspended: false, reason: "correction" })).status, 409);
  assert.equal((await call("/api/leads", target.token)).status, 401);
  const hidden = await target.client.from("leads").select("id").eq("id", lead.data.id);
  assert.ok(hidden.error, "suspended Data API requests must be rejected");
  assert.ok((await target.client.rpc("has_active_auth_session")).error, "suspended RPC requests must be rejected");
  assert.ok((await target.client.storage.from("closeflow-files").download(filePath)).error);
  // Simulate provider confirmation for the local fixture. No external API is called.
  assert.ifError((await admin.rpc("finish_account_integration_revocation", {
    p_target_user_id: target.id, p_actor_user_id: actor.id, p_provider: "slack", p_reason: "offboarding",
  })).error);
  const restore = await call("/api/admin/account-access", aal2, { user_id: target.id, suspended: false, reason: "correction" });
  assert.equal(restore.status, 200);
  assert.equal((await call("/api/leads", target.token)).status, 401);
  assert.ok((await target.client.rpc("has_active_auth_session")).error, "old sessions stay blocked after restoration");
  const fresh = createClient(url, publicKey, options);
  const login = await fresh.auth.signInWithPassword({ email: target.email, password: target.password });
  assert.ifError(login.error);
  assert.equal((await call("/api/leads", login.data.session.access_token)).status, 200);
  assert.ifError((await fresh.storage.from("closeflow-files").download(filePath)).error);
  const auditDb = new pg.Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
  await auditDb.connect();
  let events;
  try {
    events = (await auditDb.query("select action, provider, actor_user_id from public.platform_access_events where target_user_id=$1", [target.id])).rows;
  } finally { await auditDb.end(); }
  assert.deepEqual(events.filter(row => row.action !== "auth_ban_state_changed").map(row => row.action).sort(), ["integration_revoked", "resumed", "suspended"]);
  assert.equal(events.filter(row => row.action === "auth_ban_state_changed").length, 4);
  // An independently imposed Auth ban must survive a CloseFlow suspension and restore attempt.
  const external = await createUser(`closeflow-external-ban-${randomUUID()}@example.invalid`);
  assert.ifError((await admin.auth.admin.updateUserById(external.id, { ban_duration: "1h" })).error);
  const externalSuspend = await call("/api/admin/account-access", aal2, { ...suspend, user_id: external.id });
  assert.equal(externalSuspend.status, 200);
  assert.equal((await externalSuspend.json()).auth_suspension, "complete");
  const externalRestore = { user_id: external.id, suspended: false, reason: "correction" };
  assert.equal((await call("/api/admin/account-access", aal2, externalRestore)).status, 409);
  const stillBanned = await admin.auth.admin.getUserById(external.id);
  assert.ok(Date.parse(stillBanned.data.user.banned_until) > Date.now());
  assert.ifError((await admin.auth.admin.updateUserById(external.id, { ban_duration: "none" })).error);
  assert.equal((await call("/api/admin/account-access", aal2, externalRestore)).status, 200);
  const newcomer = await createUser(`closeflow-onboarding-api-${randomUUID()}@example.invalid`);
  const onboardingBody = { companyName: `Local ${randomUUID()}`, quickStartMode: "lead",
    leadName: "Local Lead", leadCompany: "Local Company", leadStatus: "new", leadValue: "125" };
  const onboard = await call("/api/onboarding", newcomer.token, onboardingBody);
  assert.equal(onboard.status, 200);
  const onboarded = await onboard.json();
  extraWorkspaces.push(onboarded.workspace_id);
  const seed = await localFixtures.from("leads").select("user_id, value").eq("workspace_id", onboarded.workspace_id).single();
  assert.ifError(seed.error);
  assert.equal(seed.data.user_id, newcomer.id);
  assert.equal(Number(seed.data.value), 125);
  assert.equal((await call("/api/onboarding", newcomer.token, onboardingBody)).status, 200);
  assert.ok(events.every(row => row.actor_user_id === actor.id));
  assert.equal(events.find(row => row.action === "integration_revoked")?.provider, "slack");
  console.log("PASS local admin MFA, suspension, existing session, restoration, fresh login and audit");
} finally {
  server.kill();
  let cleanupFailed = false;
  const clean = async (operation) => {
    try { if ((await operation())?.error) cleanupFailed = true; }
    catch { cleanupFailed = true; }
  };
  if (filePath) await clean(() => admin.storage.from("closeflow-files").remove([filePath]));
  if (workspaceId) await clean(() => localFixtures.from("workspaces").delete().eq("id", workspaceId));
  for (const id of extraWorkspaces) await clean(() => localFixtures.from("workspaces").delete().eq("id", id));
  await clean(async () => {
    await db.connect();
    try {
      if (users.length) await db.query("delete from public.platform_access_events where target_user_id = any($1::uuid[]) or actor_user_id = any($1::uuid[])", [users]);
    } finally { await db.end(); }
  });
  for (const id of users) await clean(() => admin.auth.admin.deleteUser(id));
  if (cleanupFailed) throw new Error("Local synthetic fixture cleanup failed.");
}
