// Dynamic transaction-only tests for the legacy tables identified by Supabase
// Security Advisor. This suite always rolls back fixtures and test DDL.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import pg from "pg";
import { verifiedPostgresTls } from "./lib/verified-postgres-tls.mjs";

const useLocal = process.env.CLOSEFLOW_LOCAL_DB === "1";
const allowRemote = process.env.CLOSEFLOW_ALLOW_REMOTE_RLS_TEST === "YES";
if (!useLocal && !allowRemote) {
  throw new Error(
    "Refusing database access. Set CLOSEFLOW_LOCAL_DB=1 for local Supabase or explicitly set CLOSEFLOW_ALLOW_REMOTE_RLS_TEST=YES for an authorized remote test.",
  );
}

let client;
if (useLocal) {
  client = new pg.Client({
    host: "127.0.0.1",
    port: 54322,
    user: "postgres",
    password: "postgres",
    database: "postgres",
  });
} else {
  const env = Object.fromEntries(
    fs
      .readFileSync(new URL("../.env.local", import.meta.url), "utf8")
      .split(/\r?\n/)
      .filter((line) => line.includes("=") && !line.startsWith("#"))
      .map((line) => {
        const index = line.indexOf("=");
        return [line.slice(0, index), line.slice(index + 1).replace(/^"|"$/g, "")];
      }),
  );
  const endpoint = new URL(env.NEXT_PUBLIC_SUPABASE_URL);
  if (["localhost", "127.0.0.1"].includes(endpoint.hostname)) {
    throw new Error("Remote test was allowed but .env.local still points to a local Supabase instance.");
  }
  const ref = endpoint.hostname.split(".")[0];
  if (!env.SUPABASE_DB_PASSWORD) {
    throw new Error("Remote test requires SUPABASE_DB_PASSWORD in .env.local.");
  }
  client = new pg.Client({
    host: `db.${ref}.supabase.co`,
    port: 5432,
    user: `postgres.${ref}`,
    password: env.SUPABASE_DB_PASSWORD,
    database: "postgres",
    ssl: verifiedPostgresTls(),
  });
}

const migration = fs.readFileSync(
  new URL("../supabase/migrations/20261215051424_secure_legacy_table_api_grants.sql", import.meta.url),
  "utf8",
);
const privilegedMigration = fs.readFileSync(
  new URL("../supabase/migrations/20261215054154_require_active_mfa_for_workspace_privileges.sql", import.meta.url),
  "utf8",
);
const uidA = crypto.randomUUID();
const uidB = crypto.randomUUID();
const uidViewer = crypto.randomUUID();
const workspaceA = crypto.randomUUID();
const workspaceB = crypto.randomUUID();
const sessionA = crypto.randomUUID();
const sessionB = crypto.randomUUID();
const sessionViewer = crypto.randomUUID();

const claims = (userId, sessionId) =>
  JSON.stringify({ sub: userId, role: "authenticated", aal: "aal2", session_id: sessionId });

await client.connect();
try {
  await client.query("begin");
  await client.query(migration);
  await client.query(privilegedMigration);

  for (const [userId, suffix] of [[uidA, "a"], [uidB, "b"], [uidViewer, "viewer"]]) {
    await client.query(
      "insert into auth.users (id, instance_id, aud, role, email) values ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2)",
      [userId, `closeflow-legacy-rls-${suffix}-${userId}@example.invalid`],
    );
  }
  await client.query(
    "insert into public.workspaces (id,name,owner_id,plan) values ($1,'CLOSEFLOW-LEGACY-A',$2,'free'),($3,'CLOSEFLOW-LEGACY-B',$4,'free')",
    [workspaceA, uidA, workspaceB, uidB],
  );
  await client.query(
    "insert into public.workspace_members (workspace_id,user_id,role) values ($1,$2,'owner'),($3,$4,'owner'),($1,$5,'viewer')",
    [workspaceA, uidA, workspaceB, uidB, uidViewer],
  );
  await client.query(
    "insert into auth.sessions (id,user_id,aal) values ($1,$2,'aal2'),($3,$4,'aal2'),($5,$6,'aal2')",
    [sessionA, uidA, sessionB, uidB, sessionViewer, uidViewer],
  );
  const leadA = (await client.query(
    "insert into public.leads (workspace_id,user_id,name,status) values ($1,$2,'CLOSEFLOW-LEGACY-A','new') returning id",
    [workspaceA, uidA],
  )).rows[0].id;
  const leadB = (await client.query(
    "insert into public.leads (workspace_id,user_id,name,status) values ($1,$2,'CLOSEFLOW-LEGACY-B','new') returning id",
    [workspaceB, uidB],
  )).rows[0].id;

  const meetingA = (await client.query(
    "insert into public.meetings (lead_id,user_id,title,starts_at) values ($1,$2,'A meeting',now()) returning id",
    [leadA, uidA],
  )).rows[0].id;
  const meetingB = (await client.query(
    "insert into public.meetings (lead_id,user_id,title,starts_at) values ($1,$2,'B meeting',now()) returning id",
    [leadB, uidB],
  )).rows[0].id;
  const privateMeetingA = (await client.query(
    "insert into public.meetings (user_id,title,starts_at) values ($1,'A private meeting',now()) returning id",
    [uidA],
  )).rows[0].id;
  const privateMeetingB = (await client.query(
    "insert into public.meetings (user_id,title,starts_at) values ($1,'B private meeting',now()) returning id",
    [uidB],
  )).rows[0].id;
  const scoreA = (await client.query(
    "insert into public.lead_scores (lead_id,score,confidence,reason) values ($1,70,80,'synthetic A') returning id",
    [leadA],
  )).rows[0].id;
  const scoreB = (await client.query(
    "insert into public.lead_scores (lead_id,score,confidence,reason) values ($1,71,81,'synthetic B') returning id",
    [leadB],
  )).rows[0].id;

  const privileges = (await client.query(`
    select
      has_table_privilege('anon','public.meetings','select') as anon_meeting_select,
      has_table_privilege('anon','public.meetings','insert') as anon_meeting_insert,
      has_table_privilege('authenticated','public.meetings','select') as auth_meeting_select,
      has_table_privilege('authenticated','public.meetings','insert') as auth_meeting_insert,
      has_table_privilege('authenticated','public.meetings','delete') as auth_meeting_delete,
      has_table_privilege('authenticated','public.meetings','update') as auth_meeting_update,
      has_table_privilege('anon','public.lead_scores','insert') as anon_score_insert,
      has_table_privilege('authenticated','public.lead_scores','select') as auth_score_select,
      has_table_privilege('authenticated','public.lead_scores','insert') as auth_score_insert
  `)).rows[0];
  assert.equal(privileges.anon_meeting_select, false);
  assert.equal(privileges.anon_meeting_insert, false);
  assert.equal(privileges.auth_meeting_select, true);
  assert.equal(privileges.auth_meeting_insert, true);
  assert.equal(privileges.auth_meeting_delete, true);
  assert.equal(privileges.auth_meeting_update, false);
  assert.equal(privileges.anon_score_insert, false);
  assert.equal(privileges.auth_score_select, false);
  assert.equal(privileges.auth_score_insert, true);
  console.log("PASS minimum grants: meetings SELECT/INSERT/DELETE; lead_scores INSERT only; anon denied");

  await client.query("set local role authenticated");
  await client.query("select set_config('request.jwt.claim.sub',$1,true)", [uidA]);
  await client.query("select set_config('request.jwt.claims',$1,true)", [claims(uidA, sessionA)]);
  const leadControl = await client.query(
    "select auth.uid() = $1::uuid as uid_matches, public.is_workspace_member($2::uuid) as is_member, exists(select 1 from public.leads where id=$3::uuid) as can_read_lead",
    [uidA, workspaceA, leadA],
  );
  assert.equal(leadControl.rows[0].uid_matches, true);
  assert.equal(leadControl.rows[0].is_member, true);
  assert.equal(leadControl.rows[0].can_read_lead, true);
  const ownVisible = await client.query(
    "select id,title from public.meetings where id = any($1::uuid[])",
    [[meetingA, meetingB, privateMeetingA, privateMeetingB]],
  );
  assert.deepEqual(
    new Set(ownVisible.rows.map((row) => row.title)),
    new Set(["A meeting", "A private meeting"]),
    `visible meeting classes: ${ownVisible.rows.map((row) => row.title).join(", ") || "none"}`,
  );
  console.log("PASS meeting SELECT: workspace member sees workspace and own private rows only");

  const insertMeeting = async ({ userId, leadId, title }) => {
    await client.query("savepoint probe");
    try {
      const result = await client.query(
        "insert into public.meetings (lead_id,user_id,title,starts_at) values ($1,$2,$3,now())",
        [leadId, userId, title],
      );
      await client.query("rollback to savepoint probe");
      return { rowCount: result.rowCount, error: null };
    } catch (error) {
      await client.query("rollback to savepoint probe");
      return { rowCount: 0, error };
    }
  };
  const ownMeetingWrite = await insertMeeting({ userId: uidA, leadId: leadA, title: "A allowed" });
  assert.equal(ownMeetingWrite.error, null);
  assert.equal(ownMeetingWrite.rowCount, 1);
  const foreignMeetingWrite = await insertMeeting({ userId: uidA, leadId: leadB, title: "B denied" });
  assert.ok(foreignMeetingWrite.error || foreignMeetingWrite.rowCount === 0);
  const spoofedPrivateWrite = await insertMeeting({ userId: uidB, leadId: null, title: "Spoof denied" });
  assert.ok(spoofedPrivateWrite.error || spoofedPrivateWrite.rowCount === 0);
  console.log("PASS meeting INSERT: own workspace allowed; foreign lead and spoofed owner denied");

  await client.query("savepoint probe");
  try {
    const result = await client.query("delete from public.meetings where id = $1", [meetingB]);
    await client.query("rollback to savepoint probe");
    assert.equal(result.rowCount, 0);
  } catch (error) {
    await client.query("rollback to savepoint probe");
    assert.equal(error.code, "42501");
  }
  const ownDelete = await client.query("delete from public.meetings where id = $1", [privateMeetingA]);
  assert.equal(ownDelete.rowCount, 1);
  console.log("PASS meeting DELETE: foreign workspace hidden; own private row removable");

  const ownScore = await client.query(
    "insert into public.lead_scores (lead_id,score,confidence,reason) values ($1,65,75,'synthetic allowed')",
    [leadA],
  );
  assert.equal(ownScore.rowCount, 1);
  await client.query("savepoint probe");
  try {
    const result = await client.query(
      "insert into public.lead_scores (lead_id,score,confidence,reason) values ($1,66,76,'synthetic denied')",
      [leadB],
    );
    await client.query("rollback to savepoint probe");
    assert.equal(result.rowCount, 0);
  } catch (error) {
    await client.query("rollback to savepoint probe");
    assert.equal(error.code, "42501");
  }
  await client.query("savepoint probe");
  try {
    await client.query("select id from public.lead_scores where id = any($1::uuid[])", [[scoreA, scoreB]]);
    await client.query("rollback to savepoint probe");
    assert.fail("authenticated must not read lead_scores directly");
  } catch (error) {
    await client.query("rollback to savepoint probe");
    assert.equal(error.code, "42501");
  }
  console.log("PASS lead_scores: writable own workspace insert allowed; foreign insert and direct read denied");

  await client.query("select set_config('request.jwt.claim.sub',$1,true)", [uidViewer]);
  await client.query("select set_config('request.jwt.claims',$1,true)", [claims(uidViewer, sessionViewer)]);
  const viewerMeeting = await client.query("select id from public.meetings where id = $1", [meetingA]);
  assert.equal(viewerMeeting.rowCount, 1);
  await client.query("savepoint probe");
  try {
    const result = await client.query(
      "insert into public.lead_scores (lead_id,score,confidence,reason) values ($1,50,50,'viewer denied')",
      [leadA],
    );
    await client.query("rollback to savepoint probe");
    assert.equal(result.rowCount, 0);
  } catch (error) {
    await client.query("rollback to savepoint probe");
    assert.equal(error.code, "42501");
  }
  console.log("PASS viewer: can read meeting rows but cannot create AI lead scores");

  await client.query("reset role");
  const existingRestrictedTables = (await client.query(`
    select table_name
    from information_schema.tables
    where table_schema='public'
      and table_name = any($1::text[])
      and table_type='BASE TABLE'
  `, [["ai_generations", "lead_memory", "notes", "rate_limit_buckets", "team_members", "user_integrations", "workspace_import_locks"]])).rows;
  for (const { table_name: table } of existingRestrictedTables) {
    const { rows } = await client.query(
      "select has_table_privilege('anon',$1,'select') as anon_select, has_table_privilege('authenticated',$1,'select') as auth_select, has_table_privilege('authenticated',$1,'insert') as auth_insert",
      [`public.${table}`],
    );
    assert.equal(rows[0].anon_select, false, `${table}: anon SELECT remains granted`);
    assert.equal(rows[0].auth_select, false, `${table}: authenticated SELECT remains granted`);
    assert.equal(rows[0].auth_insert, false, `${table}: authenticated INSERT remains granted`);
  }
  console.log(`PASS restricted internal tables: ${existingRestrictedTables.length} existing tables deny anon/authenticated direct grants`);
} finally {
  try {
    await client.query("rollback");
  } finally {
    await client.end();
  }
}
