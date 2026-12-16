import { localFixtures } from "./local-fixtures.mjs";
// Role and workspace-switching matrix against a LOCAL Supabase stack and a LOCAL Next.js server.
// Covers smoke-run B22 (permissions matrix, server side) and B23 (workspace switching, data isolation).
// Required env: LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_KEY, LOCAL_SUPABASE_PUBLIC_KEY, BASE_URL.
// Refuses to run unless both targets are loopback. Never reads .env.local.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const { LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_KEY, LOCAL_SUPABASE_PUBLIC_KEY, BASE_URL } = process.env;
if (!LOCAL_SUPABASE_URL || !LOCAL_SUPABASE_SERVICE_KEY || !LOCAL_SUPABASE_PUBLIC_KEY || !BASE_URL) {
  throw new Error("Missing local test configuration.");
}
for (const u of [LOCAL_SUPABASE_URL, BASE_URL]) {
  if (!["127.0.0.1", "localhost"].includes(new URL(u).hostname)) {
    throw new Error("Refusing to run against a non-loopback target.");
  }
}

const authOpts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_KEY, authOpts);
let failures = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL ${name}: ${e.message}`);
  }
};

const userIds = [];
const workspaceIds = [];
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
const makeUser = async (tag) => {
  const email = `closeflow-local-${tag}-${randomUUID()}@example.invalid`;
  const password = `Cf_${randomUUID()}_R8!`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(error);
  userIds.push(data.user.id);
  const client = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_PUBLIC_KEY, authOpts);
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  assert.ifError(signInError);
  const { data: enrollment, error: enrollmentError } = await client.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `local-permissions-${tag}-${randomUUID()}`,
  });
  assert.ifError(enrollmentError);
  const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId: enrollment.id });
  assert.ifError(challengeError);
  const { data: verified, error: verifyError } = await client.auth.mfa.verify({
    factorId: enrollment.id,
    challengeId: challenge.id,
    code: totpCode(enrollment.totp.secret),
  });
  assert.ifError(verifyError);
  assert.ok(verified.access_token, "Supabase did not return an AAL2 session.");
  const { error: setSessionError } = await client.auth.setSession({
    access_token: verified.access_token,
    refresh_token: verified.refresh_token,
  });
  assert.ifError(setSessionError);
  return { id: data.user.id, token: verified.access_token, db: client, email, password };
};
const makeWorkspace = async (owner, tag, plan = "business") => {
  const ws = await localFixtures.from("workspaces").insert({ name: `LOCAL-${tag}`, owner_id: owner.id, plan }).select("id").single();
  assert.ifError(ws.error);
  workspaceIds.push(ws.data.id);
  return ws.data.id;
};
const join = async (workspaceId, user, role) => {
  const r = await localFixtures.from("workspace_members").insert({ workspace_id: workspaceId, user_id: user.id, role });
  assert.ifError(r.error);
};
const call = (user, method, path, body, cookie) =>
  fetch(new URL(path, BASE_URL), {
    method,
    headers: {
      ...(user ? { authorization: `Bearer ${user.token}` } : {}),
      ...(cookie ? {
        cookie: `closeflow_active_workspace=${cookie}`,
        "x-closeflow-workspace-id": cookie,
      } : {}),
      "content-type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const leadNames = async (user, cookie) => {
  const r = await call(user, "GET", "/api/leads?includeCompleted=true", undefined, cookie);
  assert.equal(r.status, 200);
  return (await r.json()).map((l) => l.name).sort();
};
const seedLead = async (workspaceId, userId, name) => {
  const r = await localFixtures.from("leads").insert({ workspace_id: workspaceId, user_id: userId, name, company: `${name} Co`, status: "new", value: 1 });
  assert.ifError(r.error);
};

try {
  const owner = await makeUser("owner");
  const adminUser = await makeUser("admin");
  const salesManager = await makeUser("salesmgr");
  const member = await makeUser("member");
  const viewer = await makeUser("viewer");
  const outsider = await makeUser("outsider");
  const W1 = await makeWorkspace(owner, "w1");
  await join(W1, owner, "owner");
  await join(W1, adminUser, "admin");
  await join(W1, salesManager, "sales_manager");
  await join(W1, member, "member");
  await join(W1, viewer, "viewer");
  const W2 = await makeWorkspace(outsider, "w2");
  await join(W2, outsider, "owner");

  // B22: permissions matrix
  await check("owner, admin and member may create leads; viewer may only read", async () => {
    for (const [label, user, expected] of [["owner", owner, 200], ["admin", adminUser, 200], ["member", member, 200], ["viewer", viewer, 403]]) {
      const r = await call(user, "POST", "/api/leads", { name: `Role ${label}`, company: `Role ${label} Co`, status: "new", value: 1 }, W1);
      assert.equal(r.status, expected, `${label}: ${r.status} ${await r.text()}`);
    }
    for (const user of [owner, adminUser, member, viewer]) assert.equal((await call(user, "GET", "/api/leads", undefined, W1)).status, 200);
  });

  await check("meetings and lead scores enforce workspace access through the live local API", async () => {
    const seeded = await localFixtures.from("leads").insert({
      workspace_id: W1, user_id: owner.id, name: "Local RLS meeting lead", status: "new",
    }).select("id").single();
    assert.ifError(seeded.error);
    const leadId = seeded.data.id;
    const meeting = await owner.db.from("meetings").insert({
      lead_id: leadId, user_id: owner.id, title: "Local RLS meeting", starts_at: new Date().toISOString(),
    }).select("id").single();
    assert.ifError(meeting.error);
    const visible = await viewer.db.from("meetings").select("id").eq("id", meeting.data.id);
    assert.ifError(visible.error);
    assert.equal(visible.data.length, 1, "viewer can read a workspace meeting");
    const foreign = await outsider.db.from("meetings").select("id").eq("id", meeting.data.id);
    assert.ok(foreign.error || foreign.data.length === 0, "unrelated workspace cannot read the meeting");
    const denied = await viewer.db.from("meetings").insert({
      lead_id: leadId, user_id: viewer.id, title: "Denied", starts_at: new Date().toISOString(),
    });
    assert.ok(denied.error, "viewer cannot create a meeting");
    const score = await call(owner, "POST", "/api/ai/lead-score", {
      lead: { id: leadId, status: "new", value: 1000, created_at: new Date().toISOString() },
    }, W1);
    assert.equal(score.status, 200, `lead score returned ${score.status}`);
    const stored = await localFixtures.from("lead_scores").select("id").eq("lead_id", leadId);
    assert.ifError(stored.error);
    assert.equal(stored.data.length, 1, "authorized score was persisted");
    const directScores = await owner.db.from("lead_scores").select("id").eq("lead_id", leadId);
    assert.ok(directScores.error, "direct score reads are not granted");
    const removed = await owner.db.from("meetings").delete().eq("id", meeting.data.id).select("id");
    assert.ifError(removed.error);
    assert.equal(removed.data.length, 1, "owner can delete the meeting");
  });

  await check("only the owner may change workspace settings (admin, sales manager, member, viewer cannot)", async () => {
    for (const [label, user, shouldChange] of [["admin", adminUser, false], ["sales_manager", salesManager, false], ["member", member, false], ["viewer", viewer, false], ["owner", owner, true]]) {
      const r = await user.db.from("workspaces").update({ name: `LOCAL-w1-${label}` }).eq("id", W1).select("id");
      assert.ifError(r.error);
      assert.equal(r.data.length, shouldChange ? 1 : 0, `${label} rows changed: ${r.data.length}`);
    }
    const takeover = await adminUser.db.from("workspaces").update({ owner_id: adminUser.id }).eq("id", W1).select("id");
    assert.ok(takeover.error || takeover.data.length === 0, "admin must not take over ownership");
    const stored = await localFixtures.from("workspaces").select("owner_id").eq("id", W1).single();
    assert.equal(stored.data.owner_id, owner.id);
  });

  await check("invitations: owner may invite any role, admin only non-privileged roles, member/viewer none", async () => {
    const invite = (user, role) =>
      user.db.rpc("create_workspace_invite_with_limit", {
        p_workspace_id: W1,
        p_email: `${randomUUID()}@example.invalid`,
        p_role: role,
        p_token: randomUUID(),
        p_expires_at: new Date(Date.now() + 86400000).toISOString(),
      });
    assert.ifError((await invite(owner, "owner")).error, "owner -> owner");
    assert.ifError((await invite(owner, "admin")).error, "owner -> admin");
    assert.ok((await invite(adminUser, "owner")).error, "admin must not invite owner");
    assert.ok((await invite(adminUser, "admin")).error, "admin must not invite admin");
    assert.ifError((await invite(adminUser, "member")).error, "admin -> member");
    assert.ok((await invite(member, "viewer")).error, "member must not invite");
    assert.ok((await invite(viewer, "viewer")).error, "viewer must not invite");
    const direct = await member.db.from("workspace_invites").insert({ workspace_id: W1, email: "x@example.invalid", role: "owner", token: randomUUID() });
    assert.ok(direct.error, "direct invite insert by member must be blocked");
    for (const [label, user] of [["admin", adminUser], ["sales_manager", salesManager]]) {
      const bypass = await user.db.from("workspace_invites").insert({ workspace_id: W1, email: `${label}@example.invalid`, role: "owner", token: randomUUID() });
      assert.ok(bypass.error, `${label} must not insert invites directly (bypasses role checks and seat limit)`);
    }
    const leftover = await localFixtures.from("workspace_invites").select("id").eq("workspace_id", W1).in("email", ["admin@example.invalid", "sales_manager@example.invalid", "x@example.invalid"]);
    assert.equal(leftover.data.length, 0);
  });

  await check("memberships: nobody can add members, promote to owner or touch the owner directly", async () => {
    for (const [label, user] of [["owner", owner], ["admin", adminUser], ["sales_manager", salesManager], ["member", member]]) {
      const ins = await user.db.from("workspace_members").insert({ workspace_id: W1, user_id: outsider.id, role: "member" });
      assert.ok(ins.error, `${label} must not insert memberships directly`);
    }
    const ownerRow = await localFixtures.from("workspace_members").select("role").eq("workspace_id", W1).eq("user_id", owner.id).single();
    assert.equal(ownerRow.data.role, "owner");
    for (const [label, user] of [["admin", adminUser], ["sales_manager", salesManager]]) {
      const demote = await user.db.from("workspace_members").update({ role: "viewer" }).eq("workspace_id", W1).eq("user_id", owner.id).select("role");
      assert.ok(demote.error || demote.data.length === 0, `${label} must not demote the owner`);
      const kick = await user.db.from("workspace_members").delete().eq("workspace_id", W1).eq("user_id", owner.id).select("role");
      assert.ok(kick.error || kick.data.length === 0, `${label} must not remove the owner`);
    }
    const sm = await salesManager.db.from("workspace_members").update({ role: "viewer" }).eq("workspace_id", W1).eq("user_id", member.id).select("role");
    assert.ok(sm.error || sm.data.length === 0, "sales_manager must not change roles directly");
    const stillOwner = await localFixtures.from("workspace_members").select("role").eq("workspace_id", W1).eq("user_id", owner.id).single();
    assert.equal(stillOwner.data.role, "owner");
  });

  await check("admins manage only non-admin members; the owner may manage admins but never assign owner", async () => {
    const setRole = (user, target, role) =>
      user.db.from("workspace_members").update({ role }).eq("workspace_id", W1).eq("user_id", target.id).select("role");
    const asAdmin = await setRole(adminUser, member, "viewer");
    assert.ifError(asAdmin.error);
    assert.equal(asAdmin.data.length, 1, "admin may demote a member");
    const promote = await setRole(adminUser, member, "admin");
    assert.ok(promote.error || promote.data.length === 0, "admin must not create admins");
    const toOwner = await setRole(owner, member, "owner");
    assert.ok(toOwner.error || toOwner.data.length === 0, "nobody may assign owner");
    const ownerPromotes = await setRole(owner, member, "admin");
    assert.ifError(ownerPromotes.error);
    assert.equal(ownerPromotes.data.length, 1, "owner may create admins");
    const adminOnAdmin = await setRole(adminUser, member, "viewer");
    assert.ok(adminOnAdmin.error || adminOnAdmin.data.length === 0, "admin must not touch other admins");
    const selfEscalate = await setRole(adminUser, adminUser, "owner");
    assert.ok(selfEscalate.error || selfEscalate.data.length === 0, "admin must not escalate self");
    const ownerRestores = await setRole(owner, member, "member");
    assert.ifError(ownerRestores.error);
    const rows = await localFixtures.from("workspace_members").select("user_id").eq("workspace_id", W1);
    assert.ok(rows.data.some((r) => r.user_id === owner.id));
  });

  await check("members cannot escalate their own role or add members directly", async () => {
    for (const [label, user] of [["member", member], ["viewer", viewer], ["admin", adminUser]]) {
      const up = await user.db.from("workspace_members").update({ role: "owner" }).eq("workspace_id", W1).eq("user_id", user.id).select("role");
      assert.ok(up.error || up.data.length === 0, `${label} escalated own role`);
    }
    const ins = await member.db.from("workspace_members").insert({ workspace_id: W1, user_id: outsider.id, role: "owner" });
    assert.ok(ins.error, "member must not add members");
    const stored = await localFixtures.from("workspace_members").select("role").eq("workspace_id", W1).eq("user_id", member.id).single();
    assert.equal(stored.data.role, "member");
  });

  await check("admin pages: platform admin API is forbidden for workspace owner, admin and member", async () => {
    for (const user of [owner, adminUser, salesManager, member, viewer]) {
      for (const path of ["/api/admin/overview", "/api/admin/users"]) {
        const r = await call(user, "GET", path);
        assert.ok([401, 403].includes(r.status), `${path} returned ${r.status}`);
      }
    }
    assert.equal((await call(null, "GET", "/api/admin/overview")).status, 401);
  });

  await check("member API authorization: privileged workspace routes refuse members and outsiders", async () => {
    for (const [path, body] of [
      ["/api/workspaces/invite", { workspace_id: W1, email: "n@example.invalid", role: "member" }],
      ["/api/workspaces/update-role", { workspace_id: W1, user_id: viewer.id, role: "admin" }],
      ["/api/workspaces/remove-member", { workspace_id: W1, user_id: viewer.id }],
      ["/api/workspaces/delete", { workspace_id: W1 }],
    ]) {
      for (const user of [member, viewer, outsider]) {
        const r = await call(user, "POST", path, body);
        assert.ok([400, 401, 403, 404].includes(r.status), `${path} as non-manager returned ${r.status}`);
      }
    }
    const members = await localFixtures.from("workspace_members").select("user_id").eq("workspace_id", W1);
    assert.equal(members.data.length, 5, "membership must be unchanged");
  });

  // B23: workspace switching and data isolation
  const dual = await makeUser("dual");
  const WA = await makeWorkspace(dual, "wa");
  await join(WA, dual, "owner");
  const WB = await makeWorkspace(outsider, "wb");
  await join(WB, outsider, "owner");
  await join(WB, dual, "member");
  await seedLead(WA, dual.id, "Alpha Lead");
  await seedLead(WB, outsider.id, "Beta Lead");
  await seedLead(W2, outsider.id, "Foreign Lead");

  await check("switching workspace changes the lead list; no cookie uses the oldest membership", async () => {
    assert.deepEqual(await leadNames(dual, WA), ["Alpha Lead"]);
    assert.deepEqual(await leadNames(dual, WB), ["Beta Lead"]);
    assert.deepEqual(await leadNames(dual), ["Alpha Lead"]);
    assert.deepEqual(await leadNames(dual, WA), ["Alpha Lead"], "switching back and refreshing stays stable");
  });

  await check("a cookie for a workspace the user is not a member of never leaks its data", async () => {
    const names = await leadNames(dual, W2);
    assert.ok(!names.includes("Foreign Lead"), `leaked: ${names}`);
    assert.deepEqual(names, ["Alpha Lead"]);
    const forged = await call(dual, "GET", "/api/leads?includeCompleted=true", undefined, "not-a-uuid");
    assert.ok([200, 403, 500].includes(forged.status));
    if (forged.status === 200) assert.ok(!(await forged.json()).some((l) => l.name === "Foreign Lead"));
  });

  await check("direct database reads are isolated per workspace for the same user", async () => {
    const own = await dual.db.from("leads").select("name");
    assert.ifError(own.error);
    assert.deepEqual(own.data.map((l) => l.name).sort(), ["Alpha Lead", "Beta Lead"]);
    const foreign = await dual.db.from("leads").select("name").eq("workspace_id", W2);
    assert.deepEqual(foreign.data, []);
  });

  await check("customers export and calendar events follow the active workspace", async () => {
    const resA = await call(dual, "GET", "/api/customers/export", undefined, WA);
    const resB = await call(dual, "GET", "/api/customers/export", undefined, WB);
    const exportA = await resA.text();
    const exportB = await resB.text();
    assert.equal(resA.status, 200, exportA);
    assert.equal(resB.status, 200, exportB);
    assert.match(exportA, /Alpha Lead Co/);
    assert.ok(!/Beta Lead Co/.test(exportA));
    assert.match(exportB, /Beta Lead Co/);
    assert.ok(!/Alpha Lead Co/.test(exportB));
    for (const ws of [WA, WB]) assert.equal((await call(dual, "GET", "/api/calendar/events", undefined, ws)).status, 200);
  });

  await check("writes after switching land in the active workspace only", async () => {
    const r = await call(dual, "POST", "/api/leads", { name: "Switched Write", company: "Switched Co", status: "new", value: 1 }, WB);
    assert.equal(r.status, 200, await r.text());
    const inA = await localFixtures.from("leads").select("id").eq("workspace_id", WA).eq("name", "Switched Write");
    const inB = await localFixtures.from("leads").select("id").eq("workspace_id", WB).eq("name", "Switched Write");
    assert.equal(inA.data.length, 0);
    assert.equal(inB.data.length, 1);
  });

  await check("offboarding protects owners and restricts admin removal", async () => {
    for (const [actor, target] of [[owner, owner], [adminUser, owner], [adminUser, adminUser]]) {
      const r = await call(actor, "POST", "/api/workspaces/remove-member", {
        workspace_id: W1, user_id: target.id,
      }, W1);
      assert.equal(r.status, 403);
    }
    const stored = await localFixtures.from("workspace_members").select("user_id")
      .eq("workspace_id", W1).in("user_id", [owner.id, adminUser.id]);
    assert.ifError(stored.error);
    assert.equal(stored.data.length, 2);
  });

  await check("offboarding removes workspace access from an already signed-in member", async () => {
    const before = await member.db.from("leads").select("id").eq("workspace_id", W1);
    assert.ifError(before.error);
    assert.ok(before.data.length > 0, "member must have a meaningful workspace fixture");
    const removed = await call(owner, "POST", "/api/workspaces/remove-member", {
      workspace_id: W1, user_id: member.id,
    }, W1);
    assert.equal(removed.status, 200);
    const after = await member.db.from("leads").select("id").eq("workspace_id", W1);
    assert.ifError(after.error);
    assert.equal(after.data.length, 0, "removed member must lose direct workspace access");
    const api = await call(member, "GET", "/api/leads", undefined, W1);
    assert.equal(api.status, 403, "removed member must lose API workspace access");
    const audit = await localFixtures.from("audit_logs").select("id")
      .eq("workspace_id", W1).eq("event_type", "member.removed").contains("payload", { target_user_id: member.id });
    assert.ifError(audit.error);
    assert.equal(audit.data.length, 1, "offboarding must create an audit event");
    const repeated = await call(owner, "POST", "/api/workspaces/remove-member", {
      workspace_id: W1, user_id: member.id,
    }, W1);
    assert.equal(repeated.status, 404, "a removed member cannot be removed twice");
  });

  await check("offboarding one workspace preserves access to another workspace", async () => {
    const removed = await call(outsider, "POST", "/api/workspaces/remove-member", {
      workspace_id: WB, user_id: dual.id,
    }, WB);
    assert.equal(removed.status, 200);
    // The application falls back to another current membership when the
    // requested workspace is no longer available.
    const remaining = await leadNames(dual, WB);
    assert.deepEqual(remaining, ["Alpha Lead"]);
    const direct = await dual.db.from("leads").select("id").eq("workspace_id", WB);
    assert.ifError(direct.error);
    assert.equal(direct.data.length, 0);
    assert.equal((await call(dual, "GET", "/api/leads", undefined, WA)).status, 200);
  });

  await check("operator offboarding blocks a synthetic non-owner across two workspaces", async () => {
    await join(W1, member, "member");
    await join(W2, member, "member");
    const banned = await admin.auth.admin.updateUserById(member.id, { ban_duration: "24h" });
    assert.ifError(banned.error);
    for (const [actor, workspace] of [[owner, W1], [outsider, W2]]) {
      const removed = await call(actor, "POST", "/api/workspaces/remove-member", {
        workspace_id: workspace, user_id: member.id,
      }, workspace);
      assert.equal(removed.status, 200);
      const direct = await member.db.from("leads").select("id").eq("workspace_id", workspace);
      assert.ifError(direct.error);
      assert.equal(direct.data.length, 0);
      const audit = await localFixtures.from("audit_logs").select("id")
        .eq("workspace_id", workspace).eq("event_type", "member.removed")
        .contains("payload", { target_user_id: member.id });
      assert.ifError(audit.error);
      assert.equal(audit.data.length, workspace === W1 ? 2 : 1);
    }
    for (const workspace of [W1, W2]) {
      const api = await call(member, "GET", "/api/leads", undefined, workspace);
      assert.ok([401, 403].includes(api.status), `former member returned ${api.status}`);
    }
    const fresh = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_PUBLIC_KEY, authOpts);
    const login = await fresh.auth.signInWithPassword({ email: member.email, password: member.password });
    assert.ok(login.error, "a banned account must not sign in");
  });
} finally {
  for (const id of workspaceIds) await localFixtures.from("workspaces").delete().eq("id", id);
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
}

console.log(failures ? `FAILED: ${failures}` : "ALL PASS");
process.exit(failures ? 1 : 0);
