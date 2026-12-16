// Transaction-only functional test against local Supabase.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";

if (process.env.CLOSEFLOW_LOCAL_DB !== "1") throw new Error("Local database opt-in required.");
const db = new pg.Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
const migration = await readFile(new URL("../supabase/migrations/20261215152142_enforce_account_access_suspension.sql", import.meta.url), "utf8");
const [actor, target, other, workspace, targetSession, otherSession, newSession] = Array.from({ length: 7 }, randomUUID);

async function asUser(user, session) {
  await db.query("set local role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)", [
    user, JSON.stringify({ sub: user, role: "authenticated", aal: "aal2", session_id: session }),
  ]);
}
async function privileged() { await db.query("reset role"); }
async function active() { return (await db.query("select public.has_active_auth_session() as active")).rows[0].active; }
async function change(suspended, reason) {
  await db.query("set local role service_role");
  try {
    return (await db.query("select public.set_account_access_suspension($1,$2,$3,$4) as changed",
      [target, actor, suspended, reason])).rows[0].changed;
  } finally { await privileged(); }
}

await db.connect();
try {
  await db.query("begin");
  const installed = (await db.query("select to_regclass('public.account_access_suspensions') is not null as installed")).rows[0].installed;
  if (!installed) await db.query(migration);
  for (const [signature, file] of [
    ["public.finish_account_integration_revocation(uuid,uuid,text,text)", "20261215163159_protect_suspended_account_integrations.sql"],
    ["public.record_account_auth_ban_state(uuid,uuid,text,text,timestamptz,text)", "20261215170153_track_account_auth_suspension.sql"],
  ]) {
    const present = (await db.query("select to_regprocedure($1) is not null as present", [signature])).rows[0].present;
    if (!present) await db.query(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
  }
  for (const id of [actor, target, other]) {
    await db.query("insert into auth.users (id,instance_id,aud,role,email) values ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2)", [id, `local-access-${id}@example.invalid`]);
  }
  await db.query("insert into auth.sessions (id,user_id,aal) values ($1,$2,'aal2'),($3,$4,'aal2')",
    [targetSession, target, otherSession, other]);
  await db.query("insert into public.workspaces (id,name,owner_id,plan) values ($1,'Local access test',$2,'free')", [workspace, other]);
  await db.query("insert into public.workspace_members (workspace_id,user_id,role) values ($1,$2,'member') on conflict do nothing", [workspace,target]);
  await db.query("insert into public.workspace_members (workspace_id,user_id,role) values ($1,$2,'owner') on conflict do nothing", [workspace,other]);
  const lead = (await db.query("insert into public.leads (workspace_id,user_id,name,status) values ($1,$2,'Local access fixture','new') returning id", [workspace,other])).rows[0].id;
  const visible = async () => (await db.query("select id from public.leads where id=$1", [lead])).rowCount;

  for (const [role, writable, manager] of [
    ["admin", true, true], ["sales_manager", true, true], ["sales_rep", true, false],
    ["member", true, false], ["viewer", false, false],
  ]) {
    await db.query("update public.workspace_members set role=$1 where workspace_id=$2 and user_id=$3", [role,workspace,target]);
    await asUser(target, targetSession);
    const result = (await db.query("select public.workspace_role_of($1) as role, public.can_write_workspace($1) as writable, public.is_workspace_manager($1) as manager", [workspace])).rows[0];
    assert.deepEqual(result, { role, writable, manager });
    await privileged();
  }
  await db.query("update public.workspace_members set role='member' where workspace_id=$1 and user_id=$2", [workspace,target]);
  await asUser(target, targetSession);
  assert.equal(await active(), true);
  assert.equal(await visible(), 1);
  await db.query("savepoint denied");
  try {
    await db.query("select public.set_account_access_suspension($1,$2,true,'offboarding')", [target,actor]);
    assert.fail("client must not change suspension");
  } catch (error) {
    assert.equal(error.code, "42501");
  } finally { await db.query("rollback to savepoint denied"); }
  await privileged();
  assert.equal(await change(true, "offboarding"), true);
  assert.equal(await change(true, "offboarding"), false);
  await asUser(target, targetSession);
  assert.equal(await active(), false);
  assert.equal(await visible(), 0);
  await privileged();
  await asUser(other, otherSession);
  assert.equal(await active(), true);
  assert.equal(await visible(), 1);
  await privileged();
  // The database requires confirmed Auth cleanup before restoration.
  await db.query("savepoint pending_restore");
  try {
    await db.query("select public.set_account_access_suspension($1,$2,false,'correction')", [target, actor]);
    assert.fail("pending Auth suspension must prevent restoration");
  } catch (error) { assert.equal(error.code, "55000"); }
  finally { await db.query("rollback to savepoint pending_restore"); }
  for (const [from, to, until] of [
    ["pending", "applying", null], ["applying", "managed", "2099-01-01T00:00:00Z"],
    ["managed", "clearing", "2099-01-01T00:00:00Z"], ["clearing", "cleared", null],
  ]) {
    const result = await db.query("select public.record_account_auth_ban_state($1,$2,$3,$4,$5,$6) as changed",
      [target, actor, from, to, until, "correction"]);
    assert.equal(result.rows[0].changed, true);
  }
  assert.equal(await change(false, "correction"), true);
  await asUser(target, targetSession);
  assert.equal(await active(), false, "old sessions remain blocked after restoration");
  await privileged();
  await db.query("insert into auth.sessions (id,user_id,aal,created_at) values ($1,$2,'aal2',clock_timestamp())", [newSession,target]);
  await asUser(target, newSession);
  assert.equal(await active(), true);
  assert.equal(await visible(), 1);
  await privileged();
  const events = await db.query("select action from public.platform_access_events where target_user_id=$1 and action in ('suspended','resumed') order by created_at, action", [target]);
  assert.deepEqual(events.rows.map(row => row.action).sort(), ["resumed", "suspended"]);
  console.log("PASS suspension, isolation, restoration, old/new sessions and atomic audit");
} finally {
  try { await db.query("rollback"); } finally { await db.end(); }
}
