import { localFixtures } from "./local-fixtures.mjs";
// Local-only AAL1/AAL2 integration tests for privileged read routes.
// Required env: LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_KEY,
// LOCAL_SUPABASE_PUBLIC_KEY, BASE_URL. Refuses non-loopback targets and only
// deletes the synthetic workspace and Auth user IDs created by this run.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const {
  LOCAL_SUPABASE_URL,
  LOCAL_SUPABASE_SERVICE_KEY,
  LOCAL_SUPABASE_PUBLIC_KEY,
  BASE_URL,
} = process.env;

if (!LOCAL_SUPABASE_URL || !LOCAL_SUPABASE_SERVICE_KEY || !LOCAL_SUPABASE_PUBLIC_KEY || !BASE_URL) {
  throw new Error("Missing local test configuration.");
}

const localHosts = new Set(["127.0.0.1", "localhost", "::1"]);
const supabaseUrl = new URL(LOCAL_SUPABASE_URL);
const baseUrl = new URL(BASE_URL);
if (!localHosts.has(supabaseUrl.hostname) || !localHosts.has(baseUrl.hostname)) {
  throw new Error("Refusing to run against a non-loopback target.");
}
if (baseUrl.protocol !== "http:" || baseUrl.port !== "3000") {
  throw new Error("Refusing to run unless BASE_URL is the local Next.js server on port 3000.");
}

const authOptions = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_KEY, authOptions);
const publicClient = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_PUBLIC_KEY, authOptions);
const fixtureId = randomUUID();
const createdUserIds = [];
let createdWorkspaceId;
let failures = 0;

const check = async (label, run) => {
  try {
    await run();
    console.log(`PASS ${label}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${label}: ${error instanceof Error ? error.message : "unexpected error"}`);
  }
};

const jwtAal = (token) => {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return payload.aal;
  } catch {
    return null;
  }
};

const totpCode = (base32Secret) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const character of base32Secret.replace(/=+$/, "").toUpperCase()) {
    const value = alphabet.indexOf(character);
    if (value < 0) throw new Error("Supabase returned an invalid TOTP secret.");
    bits += value.toString(2).padStart(5, "0");
  }
  const key = Buffer.from(bits.match(/.{8}/g).map((chunk) => Number.parseInt(chunk, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const value = ((digest[offset] & 0x7f) << 24)
    | (digest[offset + 1] << 16)
    | (digest[offset + 2] << 8)
    | digest[offset + 3];
  return String(value % 1_000_000).padStart(6, "0");
};

const makeOwner = async () => {
  const email = `closeflow-local-mfa-${fixtureId}@example.invalid`;
  const password = `Cf_${randomUUID()}_R8!`;
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { closeflow_test_fixture: fixtureId },
  });
  assert.ifError(createError);
  createdUserIds.push(created.user.id);

  const { data: signedIn, error: signInError } = await publicClient.auth.signInWithPassword({ email, password });
  assert.ifError(signInError);
  assert.ok(signedIn.session?.access_token, "Supabase did not return an AAL1 session.");

  const { data: enrollment, error: enrollmentError } = await publicClient.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `local-security-test-${fixtureId}`,
  });
  assert.ifError(enrollmentError);
  const { data: challenge, error: challengeError } = await publicClient.auth.mfa.challenge({
    factorId: enrollment.id,
  });
  assert.ifError(challengeError);
  const { data: verified, error: verifyError } = await publicClient.auth.mfa.verify({
    factorId: enrollment.id,
    challengeId: challenge.id,
    code: totpCode(enrollment.totp.secret),
  });
  assert.ifError(verifyError);
  assert.ok(verified.access_token, "Supabase did not return an AAL2 session.");
  assert.equal(jwtAal(signedIn.session.access_token), "aal1", "Initial sign-in token must be AAL1.");
  assert.equal(jwtAal(verified.access_token), "aal2", "Verified TOTP token must be AAL2.");

  return {
    userId: created.user.id,
    aal1: signedIn.session.access_token,
    aal2: verified.access_token,
    aal1Session: signedIn.session,
    aal2Session: {
      ...signedIn.session,
      access_token: verified.access_token,
      refresh_token: verified.refresh_token,
      expires_in: verified.expires_in,
      expires_at: Math.floor(Date.now() / 1000) + verified.expires_in,
      token_type: verified.token_type,
      user: verified.user,
    },
  };
};

const cookieHeader = (session) => {
  const name = `sb-${new URL(LOCAL_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  const parts = value.match(/.{1,3000}/g);
  return parts.length === 1 ? `${name}=${value}` : parts.map((part, index) => `${name}.${index}=${part}`).join("; ");
};

const get = (path, token, workspaceId, session) => {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (session) headers.cookie = cookieHeader(session);
  if (workspaceId) {
    headers["x-closeflow-workspace-id"] = workspaceId;
    headers.cookie = [headers.cookie, `closeflow_active_workspace=${workspaceId}`].filter(Boolean).join("; ");
  }
  return fetch(new URL(path, BASE_URL), { method: "GET", headers, cache: "no-store" });
};

try {
  const owner = await makeOwner();
  const { data: workspace, error: workspaceError } = await localFixtures.from("workspaces")
    .insert({ name: `LOCAL-MFA-${fixtureId}`, owner_id: owner.userId, plan: "free" })
    .select("id")
    .single();
  assert.ifError(workspaceError);
  createdWorkspaceId = workspace.id;

  const { error: memberError } = await localFixtures.from("workspace_members").insert({
    workspace_id: workspace.id,
    user_id: owner.userId,
    role: "owner",
  });
  assert.ifError(memberError);

  for (const [label, path] of [
    ["audit-log read", "/api/audit-logs?limit=1"],
    ["billing read", "/api/billing"],
  ]) {
    await check(`${label}: no session -> 401`, async () => {
      assert.equal((await get(path, null, workspace.id)).status, 401);
    });
    await check(`${label}: AAL1 -> 403`, async () => {
      assert.equal((await get(path, owner.aal1, workspace.id)).status, 403);
    });
    await check(`${label}: verified TOTP AAL2 -> 200`, async () => {
      assert.equal((await get(path, owner.aal2, workspace.id)).status, 200);
    });
    await check(`${label}: browser SSR cookie AAL1 -> 403`, async () => {
      assert.equal((await get(path, null, workspace.id, owner.aal1Session)).status, 403);
    });
    await check(`${label}: browser SSR cookie verified TOTP AAL2 -> 200`, async () => {
      assert.equal((await get(path, null, workspace.id, owner.aal2Session)).status, 200);
    });
  }
} finally {
  if (createdWorkspaceId) {
    const { error } = await localFixtures.from("workspaces").delete().eq("id", createdWorkspaceId);
    if (error) {
      failures += 1;
      console.error("FAIL cleanup synthetic workspace");
    }
  }
  for (const userId of createdUserIds) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) {
      failures += 1;
      console.error("FAIL cleanup synthetic Auth user");
    }
  }
}

console.log(failures ? `FAILED: ${failures}` : "ALL PASS");
process.exit(failures ? 1 : 0);
