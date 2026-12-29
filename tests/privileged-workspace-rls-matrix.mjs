// Local, transaction-only checks for workspace MFA and session enforcement.
// The migration and all synthetic Auth/CRM fixtures are rolled back.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import pg from "pg";

if (process.env.CLOSEFLOW_LOCAL_DB !== "1") {
  throw new Error("Set CLOSEFLOW_LOCAL_DB=1 to run this suite against local Supabase only.");
}
const db = new pg.Client({
  host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres",
});
const migration = fs.readFileSync(
  new URL("../supabase/migrations/20261215054154_require_active_mfa_for_workspace_privileges.sql", import.meta.url),
  "utf8",
);
const id = () => crypto.randomUUID();
const owner = id(), admin = id(), member = id(), viewer = id(), outsider = id(), newcomer = id();
const workspace = id(), foreignWorkspace = id();
const ownerAal1 = id(), ownerAal2 = id(), adminAal1 = id(), adminAal2 = id();
const memberSession = id(), viewerSession = id(), outsiderSession = id(), newcomerSession = id();

async function asUser(user, session, aal) {
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [user]);
  await db.query("select set_config('request.jwt.claims',$1,true)", [
    JSON.stringify({ sub: user, role: "authenticated", session_id: session, aal }),
  ]);
}
async function probe(sql, args = []) {
  await db.query("savepoint probe");
  try {
    const result = await db.query(sql, args);
    await db.query("rollback to savepoint probe");
    return { rows: result.rows, rowCount: result.rowCount, error: null };
  } catch (error) {
    await db.query("rollback to savepoint probe");
    return { rows: [], rowCount: 0, error };
  }
}
async function access(workspaceId = workspace) {
  return (await db.query(`
    select public.has_active_auth_session() as active,
      public.has_active_aal2_session() as aal2,
      public.workspace_role_of($1) as role,
      public.is_workspace_member($1) as member,
      public.can_write_workspace($1) as writable,
      public.is_workspace_manager($1) as manager
  `, [workspaceId])).rows[0];
}

await db.connect();
try {
  await db.query("begin");
  await db.query(migration);
  for (const [user, label] of [[owner,"owner"],[admin,"admin"],[member,"member"],[viewer,"viewer"],[outsider,"outsider"],[newcomer,"new"]]) {
    await db.query(
      "insert into auth.users (id,instance_id,aud,role,email) values ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2)",
      [user, `closeflow-privileged-rls-${label}-${user}@example.invalid`],
    );
  }
  for (const [session, user, aal] of [
    [ownerAal1,owner,"aal1"],[ownerAal2,owner,"aal2"],[adminAal1,admin,"aal1"],[adminAal2,admin,"aal2"],
    [memberSession,member,"aal1"],[viewerSession,viewer,"aal1"],[outsiderSession,outsider,"aal1"],[newcomerSession,newcomer,"aal1"],
  ]) {
    await db.query("insert into auth.sessions (id,user_id,aal) values ($1,$2,$3)", [session,user,aal]);
  }
  await db.query(
    "insert into public.workspaces (id,name,owner_id,plan) values ($1,'RLS workspace A',$2,'free'),($3,'RLS workspace B',$4,'free')",
    [workspace,owner,foreignWorkspace,outsider],
  );
  await db.query(
    "insert into public.workspace_members (workspace_id,user_id,role) values ($1,$2,'owner'),($1,$3,'admin'),($1,$4,'member'),($1,$5,'viewer'),($6,$7,'owner')",
    [workspace,owner,admin,member,viewer,foreignWorkspace,outsider],
  );
  const lead = (await db.query(
    "insert into public.leads (workspace_id,user_id,name,status) values ($1,$2,'RLS lead A','new') returning id",
    [workspace,owner],
  )).rows[0].id;
  const foreignLead = (await db.query(
    "insert into public.leads (workspace_id,user_id,name,status) values ($1,$2,'RLS lead B','new') returning id",
    [foreignWorkspace,outsider],
  )).rows[0].id;
  await db.query("set local role authenticated");

  await asUser(owner, ownerAal1, "aal1");
  assert.deepEqual(await access(), { active:true, aal2:false, role:null, member:false, writable:false, manager:false });
  assert.equal((await db.query("select id from public.leads where id=$1", [lead])).rowCount, 0);
  assert.equal((await db.query("select user_id from public.workspace_members where workspace_id=$1 and user_id=$2", [workspace,owner])).rowCount, 1);
  assert.equal((await db.query("select id from public.workspaces where id=$1", [workspace])).rowCount, 1);
  assert.equal((await probe("update public.workspaces set name='denied' where id=$1", [workspace])).rowCount, 0);
  assert.equal((await probe("update public.workspace_members set role='member' where workspace_id=$1 and user_id=$2", [workspace,viewer])).rowCount, 0);
  console.log("PASS owner AAL1: setup metadata only; workspace data and management denied");

  await asUser(owner, ownerAal2, "aal2");
  assert.deepEqual(await access(), { active:true, aal2:true, role:"owner", member:true, writable:true, manager:true });
  assert.equal((await db.query("select id from public.leads where id=any($1::uuid[])", [[lead,foreignLead]])).rowCount, 1);
  assert.equal((await probe("update public.workspaces set name='allowed' where id=$1", [workspace])).rowCount, 1);
  assert.equal((await probe("update public.workspace_members set role='member' where workspace_id=$1 and user_id=$2", [workspace,viewer])).rowCount, 1);
  console.log("PASS owner AAL2: own workspace data and permitted management allowed; foreign lead hidden");

  await asUser(admin, adminAal1, "aal1");
  assert.equal((await access()).role, null);
  assert.equal((await probe("update public.workspace_members set role='member' where workspace_id=$1 and user_id=$2", [workspace,viewer])).rowCount, 0);
  await asUser(admin, adminAal2, "aal2");
  assert.equal((await access()).role, "admin");
  assert.equal((await probe("update public.workspace_members set role='member' where workspace_id=$1 and user_id=$2", [workspace,viewer])).rowCount, 1);
  const promote = await probe("update public.workspace_members set role='admin' where workspace_id=$1 and user_id=$2", [workspace,viewer]);
  assert.ok(promote.error || promote.rowCount === 0, "admin cannot assign admin");
  console.log("PASS admin: MFA required and role assignment remains limited");

  await asUser(member, memberSession, "aal1");
  assert.deepEqual(await access(), { active:true, aal2:false, role:"member", member:true, writable:true, manager:false });
  assert.equal((await db.query("select id from public.leads where id=any($1::uuid[])", [[lead,foreignLead]])).rowCount, 1);
  await asUser(viewer, viewerSession, "aal1");
  assert.deepEqual(await access(), { active:true, aal2:false, role:"viewer", member:true, writable:false, manager:false });
  await asUser(outsider, outsiderSession, "aal1");
  assert.equal((await access()).role, null);
  assert.equal((await db.query("select id from public.leads where id=$1", [lead])).rowCount, 0);
  console.log("PASS member, viewer and unrelated workspace: role and tenant boundaries hold");

  await asUser(owner, id(), "aal2");
  assert.deepEqual(await access(), { active:false, aal2:false, role:null, member:false, writable:false, manager:false });
  assert.equal((await db.query("select id from public.leads where id=$1", [lead])).rowCount, 0);
  await asUser(owner, "not-a-uuid", "aal2");
  assert.equal((await access()).active, false);
  console.log("PASS revoked or malformed session: privileged and workspace access denied");

  await asUser(newcomer, newcomerSession, "aal1");
  const onboarding = await probe("select * from public.create_workspace_with_limit('RLS onboarding','rls-onboarding',null,null)");
  assert.equal(onboarding.error, null);
  assert.equal(onboarding.rowCount, 1);
  const directInsert = await probe("insert into public.workspaces (name,owner_id,plan) values ('direct denied',$1,'free')", [newcomer]);
  assert.ok(directInsert.error || directInsert.rowCount === 0);
  console.log("PASS onboarding: bounded workspace RPC works; direct workspace insert denied");
} finally {
  try { await db.query("rollback"); } finally { await db.end(); }
}
