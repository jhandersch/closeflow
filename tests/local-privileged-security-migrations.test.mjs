import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";

if (process.env.CLOSEFLOW_LOCAL_DB !== "1") {
  throw new Error("Set CLOSEFLOW_LOCAL_DB=1; this test targets only loopback Supabase.");
}

const localDbPort = Number(process.env.CLOSEFLOW_LOCAL_DB_PORT ?? 54322);
if (!Number.isInteger(localDbPort) || localDbPort < 1024 || localDbPort > 65535) {
  throw new Error("CLOSEFLOW_LOCAL_DB_PORT must be a valid local TCP port.");
}

const client = new pg.Client({
  host: "127.0.0.1",
  port: localDbPort,
  user: "postgres",
  password: "postgres",
  database: "postgres",
});

const report = async (name, fn) => {
  await fn();
  console.log(`PASS ${name}`);
};
const users = {
  owner: randomUUID(),
  platformAdmin: randomUUID(),
  salesManager: randomUUID(),
  member: randomUUID(),
  viewer: randomUUID(),
};
const sessions = Object.fromEntries(Object.entries(users).map(([label]) => [label, randomUUID()]));
const workspaceId = randomUUID();
const leadId = randomUUID();
const eventAt = new Date("2099-01-01T00:00:00.000Z");

const setClaims = async (userId, role, aal = "aal1", overrideSessionId = null) => {
  const sessionId = Object.entries(users).find(([, id]) => id === userId)?.[0];
  await client.query("select set_config('request.jwt.claim.sub',$1,true)", [userId || ""]);
  await client.query("select set_config('request.jwt.claim.role',$1,true)", [role]);
  await client.query("select set_config('request.jwt.claims',$1,true)", [
    JSON.stringify({
      ...(userId ? { sub: userId } : {}),
      ...(overrideSessionId || sessionId ? { session_id: overrideSessionId || sessions[sessionId] } : {}),
      role,
      aal,
    }),
  ]);
};

const withAuthenticatedUser = async (userId, aal, query, overrideSessionId = null) => {
  await client.query("reset role");
  await setClaims(userId, "authenticated", aal, overrideSessionId);
  await client.query("set local role authenticated");
  return query();
};

const assertPermissionDenied = async (query) => {
  await client.query("savepoint expected_permission_denial");
  await assert.rejects(query(), (error) => error.code === "42501");
  await client.query("rollback to savepoint expected_permission_denial");
  await client.query("release savepoint expected_permission_denial");
};
const assertDatabaseError = async (code, query) => {
  await client.query("savepoint expected_database_error");
  await assert.rejects(query(), (error) => error.code === code);
  await client.query("rollback to savepoint expected_database_error");
  await client.query("release savepoint expected_database_error");
};

try {
  await client.connect();
  await client.query("begin");
  // Replay intermediate audit-event constraints against a clean event set.
  // The surrounding transaction restores any existing local test rows below.
  await client.query("delete from public.security_events");
  await client.query(`
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('closeflow-files', 'closeflow-files', false, 20971520)
    on conflict (id) do update set file_size_limit = 20971520
  `);
  await client.query(await readFile(
    new URL("../supabase/migrations/20261210234033_revoke_unused_task_only_lead_rpcs.sql", import.meta.url),
    "utf8",
  ));
  await client.query(await readFile(
    new URL("../supabase/migrations/20261203160000_limit_workspace_files_to_4mib.sql", import.meta.url),
    "utf8",
  ));
  await client.query(await readFile(
    new URL("../supabase/migrations/20261121170000_audit_log_retention_12_months.sql", import.meta.url),
    "utf8",
  ));
  await client.query(await readFile(
    new URL("../supabase/migrations/20261204232738_restrict_audit_log_table_privileges.sql", import.meta.url),
    "utf8",
  ));
  await client.query(await readFile(
    new URL("../supabase/migrations/20261204234125_audit_auth_session_events.sql", import.meta.url),
    "utf8",
  ));
  await client.query(await readFile(
    new URL("../supabase/migrations/20261205000905_audit_platform_admin_reads.sql", import.meta.url),
    "utf8",
  ));
  await client.query(await readFile(
    new URL("../supabase/migrations/20261205001734_audit_rate_limit_thresholds.sql", import.meta.url),
    "utf8",
  ));
  await client.query(await readFile(
    new URL("../supabase/migrations/20261206100000_require_aal2_for_sales_managers.sql", import.meta.url),
    "utf8",
  ));

  for (const [label, id] of Object.entries(users)) {
    await client.query(
      "insert into auth.users (id, instance_id, aud, role, email) values ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2)",
      [id, `local-security-${label}-${id}@example.invalid`],
    );
    await client.query(
      "insert into auth.sessions (id,user_id,aal) values ($1,$2,'aal2')",
      [sessions[label], id],
    );
  }
  await client.query(
    "insert into public.workspaces (id,name,owner_id,plan) values ($1,'LOCAL-SECURITY-MIGRATION',$2,'business')",
    [workspaceId, users.owner],
  );
  await client.query(
    "insert into public.workspace_members (workspace_id,user_id,role) values ($1,$2,'owner'),($1,$3,'sales_rep'),($1,$4,'sales_rep'),($1,$5,'viewer'),($1,$6,'sales_manager')",
    [workspaceId, users.owner, users.platformAdmin, users.member, users.viewer, users.salesManager],
  );
  await client.query("insert into public.platform_admins (user_id) values ($1)", [users.platformAdmin]);
  await client.query(
    "insert into public.leads (id,workspace_id,user_id,name,status) values ($1,$2,$3,'LOCAL-SECURITY-LEAD','new')",
    [leadId, workspaceId, users.owner],
  );

  await report("audit log callers can append/read but cannot mutate or truncate", async () => {
    const privileges = await client.query(`
      select
        has_table_privilege('anon', 'public.audit_logs', 'SELECT') as anon_select,
        has_table_privilege('anon', 'public.audit_logs', 'INSERT') as anon_insert,
        has_table_privilege('authenticated', 'public.audit_logs', 'SELECT') as auth_select,
        has_table_privilege('authenticated', 'public.audit_logs', 'INSERT') as auth_insert,
        has_table_privilege('authenticated', 'public.audit_logs', 'UPDATE') as auth_update,
        has_table_privilege('authenticated', 'public.audit_logs', 'DELETE') as auth_delete,
        has_table_privilege('authenticated', 'public.audit_logs', 'TRUNCATE') as auth_truncate,
        has_table_privilege('service_role', 'public.audit_logs', 'SELECT') as service_select,
        has_table_privilege('service_role', 'public.audit_logs', 'INSERT') as service_insert,
        has_table_privilege('service_role', 'public.audit_logs', 'UPDATE') as service_update,
        has_table_privilege('service_role', 'public.audit_logs', 'DELETE') as service_delete,
        has_table_privilege('service_role', 'public.audit_logs', 'TRUNCATE') as service_truncate
    `);
    assert.deepEqual(privileges.rows[0], {
      anon_select: false,
      anon_insert: false,
      auth_select: true,
      auth_insert: true,
      auth_update: false,
      auth_delete: false,
      auth_truncate: false,
      service_select: true,
      service_insert: true,
      service_update: false,
      service_delete: false,
      service_truncate: false,
    });

    await withAuthenticatedUser(users.owner, "aal2", async () => {
      await client.query(
        "insert into public.audit_logs (workspace_id,actor_user_id,event_type,payload) values ($1,$2,'test.append','{}'::jsonb)",
        [workspaceId, users.owner],
      );
      const read = await client.query(
        "select event_type from public.audit_logs where workspace_id=$1 and event_type='test.append'",
        [workspaceId],
      );
      assert.equal(read.rows.length, 1);
      await assertPermissionDenied(() => client.query(
        "update public.audit_logs set event_type='test.changed' where workspace_id=$1 and event_type='test.append'",
        [workspaceId],
      ));
      await assertPermissionDenied(() => client.query(
        "delete from public.audit_logs where workspace_id=$1 and event_type='test.append'",
        [workspaceId],
      ));
      await assertPermissionDenied(() => client.query("truncate table public.audit_logs"));
    });

    await client.query("reset role");
    await setClaims(users.platformAdmin, "service_role");
    await client.query("set local role service_role");
    await client.query(
      "insert into public.audit_logs (workspace_id,actor_user_id,event_type,payload) values ($1,$2,'test.service_append','{}'::jsonb)",
      [workspaceId, users.platformAdmin],
    );
    await assertPermissionDenied(() => client.query(
      "delete from public.audit_logs where workspace_id=$1 and event_type='test.service_append'",
      [workspaceId],
    ));
    assert.equal(
      (await client.query("select has_function_privilege('authenticated','public.purge_expired_audit_logs(integer)','EXECUTE') as allowed")).rows[0].allowed,
      false,
    );
    assert.equal(
      (await client.query("select has_function_privilege('service_role','public.purge_expired_audit_logs(integer)','EXECUTE') as allowed")).rows[0].allowed,
      true,
    );
  });

  await report("AAL1 owner cannot call invite RPC directly; active AAL2 owner can", async () => {
    const inviteArgs = [
      workspaceId,
      `local-aal2-invite-${randomUUID()}@example.invalid`,
      randomUUID(),
      new Date("2099-01-01T00:00:00.000Z"),
    ];
    await assertPermissionDenied(() =>
      withAuthenticatedUser(users.owner, "aal1", () =>
        client.query(
          "select public.create_workspace_invite_with_limit($1,$2,'member',$3,$4) as invite_id",
          inviteArgs,
        ),
      ),
    );
    const created = await withAuthenticatedUser(users.owner, "aal2", () =>
      client.query(
        "select public.create_workspace_invite_with_limit($1,$2,'member',$3,$4) as invite_id",
        inviteArgs,
      ),
    );
    assert.ok(created.rows[0].invite_id);
  });

  await report("legacy organization invite RPC is revoked from authenticated", async () => {
    const result = await client.query(
      "select has_function_privilege('authenticated', 'public.create_organization_invite(uuid,text,text,integer)', 'EXECUTE') as allowed",
    );
    assert.equal(result.rows[0].allowed, false);
  });

  await report("legacy onboarding workspace RPC cannot be called by browser roles", async () => {
    const result = await client.query(
      "select coalesce(has_function_privilege('authenticated', to_regprocedure('public.create_onboarding_workspace(text,text,text,text)'), 'EXECUTE'), false) as authenticated_allowed, coalesce(has_function_privilege('anon', to_regprocedure('public.create_onboarding_workspace(text,text,text,text)'), 'EXECUTE'), false) as anon_allowed",
    );
    assert.equal(result.rows[0].authenticated_allowed, false);
    assert.equal(result.rows[0].anon_allowed, false);
  });

  await report("unused task-only lead RPCs are revoked from authenticated clients", async () => {
    for (const signature of [
      "public.soft_delete_lead_tasks(uuid,uuid,timestamp with time zone)",
      "public.restore_lead_tasks(uuid,uuid)",
    ]) {
      const result = await client.query(
        "select has_function_privilege('authenticated',$1,'EXECUTE') as allowed",
        [signature],
      );
      assert.equal(result.rows[0].allowed, false, `${signature} must not be callable by authenticated clients`);
    }
    await assertPermissionDenied(() =>
      withAuthenticatedUser(users.member, "aal2", () =>
        client.query("select public.restore_lead_tasks($1,$2)", [leadId, workspaceId]),
      ),
    );
  });

  await report("workspace storage bucket enforces the 4 MiB Vercel-safe file cap", async () => {
    await client.query("reset role");
    const result = await client.query(
      "select file_size_limit from storage.buckets where id = 'closeflow-files'",
    );
    assert.equal(Number(result.rows[0]?.file_size_limit), 4 * 1024 * 1024);
  });

  await report("viewer cannot claim or release the workspace import lock directly", async () => {
    await assertPermissionDenied(() =>
      withAuthenticatedUser(users.viewer, "aal1", () =>
        client.query("select public.acquire_workspace_import_lock($1,600)", [workspaceId]),
      ),
    );
    await assertPermissionDenied(() =>
      withAuthenticatedUser(users.viewer, "aal1", () =>
        client.query("select public.release_workspace_import_lock($1,$2)", [workspaceId, randomUUID()]),
      ),
    );

    const acquired = await withAuthenticatedUser(users.member, "aal1", () =>
      client.query("select public.acquire_workspace_import_lock($1,120) as token", [workspaceId]),
    );
    assert.ok(acquired.rows[0].token);
    await withAuthenticatedUser(users.member, "aal1", () =>
      client.query("select public.release_workspace_import_lock($1,$2)", [workspaceId, acquired.rows[0].token]),
    );
  });

  await report("AAL1 owner cannot read workspace CRM rows; AAL2 can", async () => {
    const aal1 = await withAuthenticatedUser(users.owner, "aal1", async () =>
      client.query("select count(*)::int as count from public.leads where workspace_id=$1", [workspaceId]),
    );
    assert.equal(aal1.rows[0].count, 0);
    const aal2 = await withAuthenticatedUser(users.owner, "aal2", async () =>
      client.query("select count(*)::int as count from public.leads where workspace_id=$1", [workspaceId]),
    );
    assert.equal(aal2.rows[0].count, 1);
  });

  await report("revoked AAL2 session cannot retain workspace CRM access", async () => {
    const mismatchedSession = await withAuthenticatedUser(
      users.owner,
      "aal2",
      () => client.query("select public.has_active_aal2_session() as active"),
      sessions.platformAdmin,
    );
    assert.equal(mismatchedSession.rows[0].active, false);

    await client.query("reset role");
    await client.query("delete from auth.sessions where id=$1", [sessions.owner]);
    const result = await withAuthenticatedUser(users.owner, "aal2", async () =>
      client.query("select count(*)::int as count from public.leads where workspace_id=$1", [workspaceId]),
    );
    assert.equal(result.rows[0].count, 0);
  });

  await report("provisioned platform admin with ordinary workspace role is blocked at AAL1", async () => {
    const aal1 = await withAuthenticatedUser(users.platformAdmin, "aal1", async () =>
      client.query("select count(*)::int as count from public.leads where workspace_id=$1", [workspaceId]),
    );
    assert.equal(aal1.rows[0].count, 0);
    const aal2 = await withAuthenticatedUser(users.platformAdmin, "aal2", async () =>
      client.query("select count(*)::int as count from public.leads where workspace_id=$1", [workspaceId]),
    );
    assert.equal(aal2.rows[0].count, 1);
  });

  await report("ordinary sales rep keeps existing workspace access at AAL1", async () => {
    const result = await withAuthenticatedUser(users.member, "aal1", async () =>
      client.query("select count(*)::int as count from public.leads where workspace_id=$1", [workspaceId]),
    );
    assert.equal(result.rows[0].count, 1);
  });

  await report("sales manager requires a verified active AAL2 session for workspace data", async () => {
    const aal1 = await withAuthenticatedUser(users.salesManager, "aal1", async () => {
      const membership = await client.query(
        "select count(*)::int as count from public.workspace_members where user_id=$1",
        [users.salesManager],
      );
      const leads = await client.query(
        "select count(*)::int as count from public.leads where workspace_id=$1",
        [workspaceId],
      );
      const write = await client.query("select public.can_write_workspace($1) as allowed", [workspaceId]);
      return { membership, leads, write };
    });
    assert.equal(aal1.membership.rows[0].count, 1, "AAL1 must allow only the role-status row");
    assert.equal(aal1.leads.rows[0].count, 0);
    assert.equal(aal1.write.rows[0].allowed, false);

    const aal2 = await withAuthenticatedUser(users.salesManager, "aal2", async () => {
      const active = await client.query("select public.has_active_aal2_session() as active");
      const leads = await client.query(
        "select count(*)::int as count from public.leads where workspace_id=$1",
        [workspaceId],
      );
      const write = await client.query("select public.can_write_workspace($1) as allowed", [workspaceId]);
      return { active, leads, write };
    });
    assert.equal(aal2.active.rows[0].active, true);
    assert.equal(aal2.leads.rows[0].count, 1);
    assert.equal(aal2.write.rows[0].allowed, true);
  });

  await report("self-membership status is available at AAL1 while other CRM data is blocked", async () => {
    const result = await withAuthenticatedUser(users.owner, "aal1", async () =>
      client.query("select count(*)::int as count from public.workspace_members where user_id=$1", [users.owner]),
    );
    assert.equal(result.rows[0].count, 1);
  });

  await report("platform-admin map and recovery events are inaccessible to authenticated users", async () => {
    await withAuthenticatedUser(users.member, "aal2", async () => {
      await assertPermissionDenied(() => client.query("select user_id from public.platform_admins"));
      await assertPermissionDenied(() =>
        client.query("insert into public.security_events (event_type) values ('mfa.recovery.started')"),
      );
      await assertPermissionDenied(() =>
        client.query("select public.apply_stripe_checkout_event($1,$2,$3,'pro',$4,$5)", [
          workspaceId,
          "cus_denied",
          "sub_denied",
          eventAt,
          "evt_denied",
        ]),
      );
    });
  });

  await report("service role can append workspace-independent MFA recovery audit events", async () => {
    await client.query("reset role");
    await setClaims(users.platformAdmin, "service_role", "aal1");
    await client.query("set local role service_role");
    await client.query(
      "insert into public.security_events (actor_user_id,event_type,details) values ($1,'mfa.recovery.started','{}'::jsonb)",
      [users.platformAdmin],
    );
    const result = await client.query(
      "select count(*)::int as count from public.security_events where actor_user_id=$1 and event_type='mfa.recovery.started'",
      [users.platformAdmin],
    );
    assert.equal(result.rows[0].count, 1);
  });

  await report("service role can record only the supported sign-in and sign-out event types", async () => {
    await client.query("reset role");
    await setClaims(users.platformAdmin, "service_role", "aal1");
    await client.query("set local role service_role");
    for (const eventType of ["auth.login.succeeded", "auth.logout.requested"]) {
      await client.query(
        "insert into public.security_events (actor_user_id,event_type) values ($1,$2)",
        [users.platformAdmin, eventType],
      );
    }
    await client.query("savepoint invalid_security_event");
    await assert.rejects(
      client.query(
        "insert into public.security_events (actor_user_id,event_type) values ($1,'auth.password.failed')",
        [users.platformAdmin],
      ),
      (error) => error.code === "23514",
    );
    await client.query("rollback to savepoint invalid_security_event");
    await client.query("release savepoint invalid_security_event");
    const result = await client.query(
      "select event_type from public.security_events where actor_user_id=$1 and event_type like 'auth.%' order by event_type",
      [users.platformAdmin],
    );
    assert.deepEqual(result.rows.map((row) => row.event_type), [
      "auth.login.succeeded",
      "auth.logout.requested",
    ]);
  });

  await report("service role can record platform-admin reads without storing user data", async () => {
    await client.query("reset role");
    await setClaims(users.platformAdmin, "service_role", "aal1");
    await client.query("set local role service_role");
    for (const eventType of ["admin.users.viewed", "admin.overview.viewed"]) {
      await client.query(
        "insert into public.security_events (actor_user_id,event_type,details) values ($1,$2,'{}'::jsonb)",
        [users.platformAdmin, eventType],
      );
    }
    const result = await client.query(
      "select event_type, details from public.security_events where actor_user_id=$1 and event_type like 'admin.%' order by event_type",
      [users.platformAdmin],
    );
    assert.deepEqual(result.rows, [
      { event_type: "admin.overview.viewed", details: {} },
      { event_type: "admin.users.viewed", details: {} },
    ]);
  });

  await report("shared rate limiter records one privacy-preserving event when a bucket first exceeds its limit", async () => {
    await client.query("reset role");
    await setClaims(null, "service_role", "aal1");
    await client.query("set local role service_role");
    const key = `security-test:burst:${randomUUID()}`;
    const first = await client.query(
      "select * from public.check_rate_limit($1,1,600)",
      [key],
    );
    assert.equal(first.rows[0].is_allowed, true);
    const second = await client.query(
      "select * from public.check_rate_limit($1,1,600)",
      [key],
    );
    assert.equal(second.rows[0].is_allowed, false);
    const third = await client.query(
      "select * from public.check_rate_limit($1,1,600)",
      [key],
    );
    assert.equal(third.rows[0].is_allowed, false);
    const events = await client.query(
      "select actor_user_id,details from public.security_events where event_type='api.rate_limit.exceeded' and details->>'category'='security-test:burst'",
    );
    assert.equal(events.rows.length, 1);
    assert.equal(events.rows[0].actor_user_id, null);
    assert.deepEqual(events.rows[0].details, {
      category: "security-test:burst",
      limit: 1,
      window_seconds: 600,
    });
    assert.doesNotMatch(JSON.stringify(events.rows[0].details), /private-key|[0-9a-f]{8}-[0-9a-f-]{27,}/i);
  });

  await report("shared rate limiter rejects client roles and invalid parameter bounds", async () => {
    await client.query("reset role");
    await client.query("set local role anon");
    await assertPermissionDenied(() => client.query(
      "select * from public.check_rate_limit('security-test:unauthorized',1,60)",
    ));
    await client.query("reset role");
    await client.query("set local role authenticated");
    await assertPermissionDenied(() => client.query(
      "select * from public.check_rate_limit('security-test:unauthorized',1,60)",
    ));
    await client.query("reset role");
    await setClaims(null, "service_role", "aal1");
    await client.query("set local role service_role");
    await assertDatabaseError("22023", () => client.query(
      "select * from public.check_rate_limit($1,1,60)", ["x".repeat(257)],
    ));
    await assertDatabaseError("22023", () => client.query(
      "select * from public.check_rate_limit('security-test:invalid-limit',0,60)",
    ));
    await assertDatabaseError("22023", () => client.query(
      "select * from public.check_rate_limit('security-test:invalid-window',1,604801)",
    ));
  });

  await report("repeated rate-limit buckets create one aggregated anomaly event per category window", async () => {
    await client.query("reset role");
    await setClaims(null, "service_role", "aal1");
    await client.query("set local role service_role");
    for (let index = 0; index < 10; index += 1) {
      const key = `security-test:anomaly:${randomUUID()}`;
      const first = await client.query("select is_allowed from public.check_rate_limit($1,1,600)", [key]);
      const crossing = await client.query("select is_allowed from public.check_rate_limit($1,1,600)", [key]);
      assert.equal(first.rows[0].is_allowed, true);
      assert.equal(crossing.rows[0].is_allowed, false);
    }
    const firstBurst = await client.query(
      "select actor_user_id,details from public.security_events where event_type='api.rate_limit.burst_detected' and details->>'category'='security-test:anomaly'",
    );
    assert.equal(firstBurst.rows.length, 1);
    assert.equal(firstBurst.rows[0].actor_user_id, null);
    assert.deepEqual(firstBurst.rows[0].details, {
      category: "security-test:anomaly",
      threshold: 10,
      window_seconds: 900,
      observed_buckets: 10,
    });

    const additionalKey = `security-test:anomaly:${randomUUID()}`;
    await client.query("select * from public.check_rate_limit($1,1,600)", [additionalKey]);
    await client.query("select * from public.check_rate_limit($1,1,600)", [additionalKey]);
    const afterMoreBuckets = await client.query(
      "select count(*)::integer as count from public.security_events where event_type='api.rate_limit.burst_detected' and details->>'category'='security-test:anomaly'",
    );
    assert.equal(afterMoreBuckets.rows[0].count, 1);
    assert.doesNotMatch(JSON.stringify(firstBurst.rows[0].details), /[0-9a-f]{8}-[0-9a-f-]{27,}/i);
  });

  await report("Stripe checkout RPC applies newer events atomically and ignores older ones", async () => {
    await client.query("reset role");
    await setClaims(null, "service_role");
    await client.query("set local role service_role");
    const first = await client.query(
      "select public.apply_stripe_checkout_event($1,$2,$3,'pro',$4,$5) as applied",
      [workspaceId, "cus_local_security", "sub_local_security", eventAt, "evt_local_a"],
    );
    assert.equal(first.rows[0].applied, true);
    const newerAt = new Date(eventAt.getTime() + 60_000);
    const newer = await client.query(
      "select public.apply_stripe_checkout_event($1,$2,$3,'business',$4,$5) as applied",
      [workspaceId, "cus_local_security", "sub_local_security", newerAt, "evt_local_b"],
    );
    assert.equal(newer.rows[0].applied, true);
    const older = await client.query(
      "select public.apply_stripe_checkout_event($1,$2,$3,'pro',$4,$5) as applied",
      [workspaceId, "cus_local_security", "sub_local_security", eventAt, "evt_local_z"],
    );
    assert.equal(older.rows[0].applied, false);
    const sameTimestampWinner = await client.query(
      "select public.apply_stripe_checkout_event($1,$2,$3,'pro',$4,$5) as applied",
      [workspaceId, "cus_local_security", "sub_local_security", newerAt, "evt_zzz"],
    );
    assert.equal(sameTimestampWinner.rows[0].applied, true);
    const sameTimestampLoser = await client.query(
      "select public.apply_stripe_checkout_event($1,$2,$3,'business',$4,$5) as applied",
      [workspaceId, "cus_local_security", "sub_local_security", newerAt, "evt_aaa"],
    );
    assert.equal(sameTimestampLoser.rows[0].applied, false);
    const row = await client.query(
      "select plan,last_stripe_event_at,last_stripe_event_id from public.subscriptions where workspace_id=$1",
      [workspaceId],
    );
    assert.equal(row.rows[0].plan, "pro");
    assert.equal(row.rows[0].last_stripe_event_id, "evt_zzz");
    assert.equal(new Date(row.rows[0].last_stripe_event_at).getTime(), newerAt.getTime());
  });

  await client.query("rollback");
} catch (error) {
  await client.query("rollback").catch(() => undefined);
  throw error;
} finally {
  await client.end();
}
