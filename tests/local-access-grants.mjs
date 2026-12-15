// Verify the declared access contract for the functions used by account and workspace access.
import assert from "node:assert/strict";
import pg from "pg";

if (process.env.CLOSEFLOW_LOCAL_DB !== "1") throw new Error("Local database opt-in required.");
const db = new pg.Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
const functions = [
  ["public.has_active_auth_session()", true],
  ["public.has_active_aal2_session()", true],
  ["public.workspace_role_of(uuid)", true],
  ["public.is_workspace_member(uuid)", true],
  ["public.can_write_workspace(uuid)", true],
  ["public.create_workspace_with_limit(text,text,text,text)", true],
  ["public.check_rate_limit(text,integer,integer)", false],
  ["public.set_account_access_suspension(uuid,uuid,boolean,text)", false],
  ["public.finish_account_integration_revocation(uuid,uuid,text,text)", false],
  ["public.record_account_auth_ban_state(uuid,uuid,text,text,timestamptz,text)", false],
  ["public.save_user_integration(uuid,text,text,text,text[])", false],
  ["public.read_user_integration(uuid,text,boolean)", false],
  ["public.list_user_integrations(uuid)", false],
  ["public.list_integration_users(uuid[])", false],
  ["public.delete_user_integration(uuid,text)", false],
  ["public.get_account_access_status(uuid[])", false],
];
await db.connect();
try {
  await db.query("begin read only");
  for (const [signature, authenticated] of functions) {
    const row = (await db.query(`select
      has_function_privilege('anon', $1::regprocedure, 'execute') as anon,
      has_function_privilege('authenticated', $1::regprocedure, 'execute') as authenticated,
      has_function_privilege('service_role', $1::regprocedure, 'execute') as service`, [signature])).rows[0];
    assert.deepEqual(row, { anon: false, authenticated, service: true }, signature);
  }
  const gate = (await db.query(`select has_function_privilege('anon','public.enforce_account_access()','execute') as anon,
    has_function_privilege('authenticated','public.enforce_account_access()','execute') as authenticated,
    has_function_privilege('service_role','public.enforce_account_access()','execute') as service`)).rows[0];
  assert.deepEqual(gate, { anon: true, authenticated: true, service: true });
  for (const role of ["anon", "authenticated", "service_role"]) {
    for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      const row = (await db.query("select has_table_privilege($1,'public.user_integrations',$2) as allowed", [role, privilege])).rows[0];
      assert.equal(row.allowed, false, `user_integrations ${role} ${privilege}`);
    }
  }
  for (const table of ["public.account_access_suspensions", "public.platform_access_events"]) {
    for (const role of ["anon", "authenticated", "service_role"]) {
      for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
        const row = (await db.query("select has_table_privilege($1,$2,$3) as allowed", [role,table,privilege])).rows[0];
        assert.equal(row.allowed, false, `${table} ${role} ${privilege}`);
      }
    }
  }
  const bucket = (await db.query("select public from storage.buckets where id='closeflow-files'")).rows[0];
  assert.equal(bucket?.public, false, "CloseFlow files must remain private");
  console.log(`PASS ${functions.length} function grants, private access tables and private file bucket`);
} finally {
  try { await db.query("rollback"); } finally { await db.end(); }
}
