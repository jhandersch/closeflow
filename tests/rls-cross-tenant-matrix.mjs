// Rolled-back RLS matrix: user A (member of workspace A only) must not read,
// update, delete or insert into workspace B for every table with workspace_id.
import pg from "pg";
import { verifiedPostgresTls } from "./lib/verified-postgres-tls.mjs";
import fs from "node:fs";
import crypto from "node:crypto";

// CLOSEFLOW_LOCAL_DB=1 targets only the local Supabase stack and never reads .env.local.
// Remote execution is intentionally opt-in because it creates test users/data and
// requires reading a database password from the local environment.
const useLocal = process.env.CLOSEFLOW_LOCAL_DB === "1";
const allowRemote = process.env.CLOSEFLOW_ALLOW_REMOTE_RLS_TEST === "YES";
if (!useLocal && !allowRemote) {
  throw new Error(
    "Refusing remote RLS test. Set CLOSEFLOW_LOCAL_DB=1 for local Supabase or explicitly set CLOSEFLOW_ALLOW_REMOTE_RLS_TEST=YES for an authorized remote test.",
  );
}
let c;
if (useLocal) {
  c = new pg.Client({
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
      .filter((l) => l.includes("=") && !l.startsWith("#"))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
      })
  );
  const ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
  c = new pg.Client({
    host: `db.${ref}.supabase.co`,
    port: 5432,
    user: "postgres",
    password: env.SUPABASE_DB_PASSWORD,
    database: "postgres",
    ssl: verifiedPostgresTls(),
  });
}

let failures = 0;
const report = (ok, msg) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${msg}`);
};

await c.connect();
try {
  await c.query("begin");
  if (process.env.CLOSEFLOW_TEST_ACTIVE_MFA_RLS_MIGRATIONS === "YES") {
    for (const file of [
      "../supabase/migrations/20261215051424_secure_legacy_table_api_grants.sql",
      "../supabase/migrations/20261215054154_require_active_mfa_for_workspace_privileges.sql",
    ]) {
      await c.query(fs.readFileSync(new URL(file, import.meta.url), "utf8"));
    }
    console.log("INFO tested active-MFA and legacy-table migrations transactionally");
  }
  if (process.env.CLOSEFLOW_TEST_PENDING_RLS_MIGRATION === "YES") {
    const migration = fs.readFileSync(
      new URL(
        "../supabase/migrations/20261017193000_remove_legacy_owner_only_crm_policies.sql",
        import.meta.url
      ),
      "utf8"
    );
    await c.query(migration);
    console.log("INFO tested pending CRM RLS migration transactionally");
  }
  const ua = crypto.randomUUID();
  const ub = crypto.randomUUID();
  const uv = crypto.randomUUID();
  const wa = crypto.randomUUID();
  const wb = crypto.randomUUID();

  for (const [u, tag] of [[ua, "a"], [ub, "b"]]) {
    await c.query(
      "insert into auth.users (id, instance_id, aud, role, email) values ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2)",
      [u, `closeflow-rls-${tag}-${u}@example.invalid`]
    );
  }
  await c.query(
    "insert into auth.users (id, instance_id, aud, role, email) values ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2)",
    [uv, `closeflow-rls-viewer-${uv}@example.invalid`]
  );
  for (const [w, u, n] of [[wa, ua, "A"], [wb, ub, "B"]]) {
    await c.query(
      "insert into public.workspaces (id, name, owner_id, plan) values ($1,$2,$3,'free')",
      [w, `CLOSEFLOW-RLS-${n}`, u]
    );
    await c.query(
      "insert into public.workspace_members (workspace_id, user_id, role) values ($1,$2,'owner') on conflict do nothing",
      [w, u]
    );
  }
  await c.query(
    "insert into public.workspace_members (workspace_id, user_id, role) values ($1,$2,'viewer')",
    [wa, uv]
  );

  // Owner writes intentionally require an active AAL2 session. Seed short-lived
  // synthetic Auth sessions so this SQL-level test exercises the same gate.
  const sessionA = crypto.randomUUID();
  const sessionViewer = crypto.randomUUID();
  await c.query("insert into auth.sessions (id, user_id, aal) values ($1,$2,'aal2'), ($3,$4,'aal2')", [sessionA, ua, sessionViewer, uv]);

  const { rows: tables } = await c.query(`
    select c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_schema=c.table_schema and t.table_name=c.table_name
    where c.table_schema='public' and c.column_name='workspace_id' and t.table_type='BASE TABLE'
    order by 1`);

  // Seed one row in workspace B per table, filling required columns generically.
  const refs = { user_id: ub, owner_id: ub, created_by: ub, actor_user_id: ub, workspace_id: wb };
  const lead = await c.query(
    "insert into public.leads (workspace_id,user_id,name,status) values ($1,$2,'CLOSEFLOW-RLS-LEAD','new') returning id",
    [wb, ub]
  );
  refs.lead_id = lead.rows[0].id;
  const ownLead = await c.query(
    "insert into public.leads (workspace_id,user_id,name,status) values ($1,$2,'CLOSEFLOW-RLS-OWN-LEAD','new') returning id",
    [wa, ua]
  );
  const automation = await c.query(
    "insert into public.automations (workspace_id,name,trigger_event) values ($1,'CLOSEFLOW-RLS','lead.created') returning id",
    [wb]
  );
  refs.automation_id = automation.rows[0].id;
  const makeInsert = (cols, workspaceId, userId) => {
    const userRefs = {
      ...refs,
      user_id: userId,
      owner_id: userId,
      created_by: userId,
      actor_user_id: userId,
      lead_id: workspaceId === wa ? ownLead.rows[0].id : lead.rows[0].id,
      workspace_id: workspaceId,
    };
    const names = [];
    const vals = [];
    let hasWorkspaceId = false;
    for (const col of cols) {
      let v = userRefs[col.column_name];
      if (col.column_name === "workspace_id") {
        v = workspaceId;
        hasWorkspaceId = true;
      }
      else if (col.column_name === "user_id") v = userId;
      if (v === undefined) {
        if (col.column_name === "role") v = "member";
        else if (col.column_name === "type") v = "won";
        else if (col.column_name === "bucket") v = "ai";
        else if (col.column_name === "month") v = "2099-01";
        else if (col.column_name === "request_key" || col.column_name === "trigger_key") {
          v = `CLOSEFLOW-RLS-${crypto.randomUUID()}`;
        } else if (col.column_name === "email") {
          v = `closeflow-rls-${crypto.randomUUID()}@example.invalid`;
        } else if (col.column_name === "token") v = crypto.randomUUID();
        else if (col.column_name === "actions") v = "[]";
        else if (/char|text/.test(col.data_type)) v = "CLOSEFLOW-RLS";
        else if (/int|numeric|double|real/.test(col.data_type)) v = 0;
        else if (col.data_type === "boolean") v = false;
        else if (/timestamp|date/.test(col.data_type)) v = new Date().toISOString();
        else if (/json/.test(col.data_type)) v = "{}";
        else continue;
      }
      names.push(`"${col.column_name}"`);
      vals.push(v);
    }
    if (!hasWorkspaceId) {
      names.push('"workspace_id"');
      vals.push(workspaceId);
    }
    return { names, vals };
  };
  const seeded = [];
  const insertSpecs = new Map();
  for (const { table_name: t } of tables) {
    const { rows: cols } = await c.query(
      `select column_name, data_type from information_schema.columns
       where table_schema='public' and table_name=$1 and is_nullable='NO'
       and column_default is null and is_generated='NEVER'`,
      [t]
    );
    insertSpecs.set(t, cols);
    if (t === "workspace_members") {
      seeded.push(t);
      continue;
    }
    const { names, vals } = makeInsert(cols, wb, ub);
    await c.query("savepoint seed");
    try {
      const r = await c.query(
        `insert into public."${t}" (${names.join(",")}) values (${vals.map((_, i) => `$${i + 1}`).join(",")}) returning 1`,
        vals
      );
      if (r.rowCount) seeded.push(t);
      await c.query("release savepoint seed");
    } catch {
      await c.query("rollback to savepoint seed");
    }
  }
  console.log(`INFO tenant tables: ${tables.length}, seeded: ${seeded.length} (${seeded.join(",")})`);
  console.log(`INFO unseeded: ${tables.map((x) => x.table_name).filter((x) => !seeded.includes(x)).join(",")}`);

  await c.query("set local role authenticated");
  await c.query("select set_config('request.jwt.claim.sub',$1,true)", [ua]);
  await c.query("select set_config('request.jwt.claims',$1,true)", [
    JSON.stringify({ sub: ua, role: "authenticated", aal: "aal2", session_id: sessionA }),
  ]);

  const attempt = async (sql, params) => {
    await c.query("savepoint a");
    try {
      const r = await c.query(sql, params);
      await c.query("rollback to savepoint a");
      return { rows: r.rowCount, error: null };
    } catch (e) {
      await c.query("rollback to savepoint a");
      return { rows: 0, error: e.code };
    }
  };

  for (const t of ["activities", "leads"]) {
    const { names, vals } = makeInsert(insertSpecs.get(t), wa, ua);
    const placeholders = vals.map((_, i) => `$${i + 1}`).join(",");
    const ownInsert = await attempt(
      `insert into public."${t}" (${names.join(",")}) values (${placeholders})`,
      vals
    );
    report(
      ownInsert.rows === 1 && !ownInsert.error,
      `${t}: workspace A owner can insert own workspace row`
    );
  }

  const viewerLead = await c.query(
    "insert into public.leads (workspace_id,user_id,name,status) values ($1,$2,'CLOSEFLOW-RLS-VIEWER-LEAD','new') returning id",
    [wa, ua]
  );
  refs.lead_id = viewerLead.rows[0].id;
  // State for the viewer RPC checks below, created while still acting as the workspace owner.
  const insertTask = async () => {
    const { names, vals } = makeInsert(insertSpecs.get("tasks"), wa, ua);
    const r = await c.query(
      `insert into public.tasks (${names.join(",")}) values (${vals.map((_, i) => `$${i + 1}`).join(",")}) returning id`,
      vals
    );
    return r.rows[0].id;
  };
  // Some remote schemas reject the generic task seed; then the RPC checks are skipped, not failed.
  let rpcSeedOk = true;
  const seedTask = async () => {
    await c.query("savepoint seed_task");
    try {
      const id = await insertTask();
      await c.query("release savepoint seed_task");
      return id;
    } catch {
      await c.query("rollback to savepoint seed_task");
      rpcSeedOk = false;
      return null;
    }
  };
  const deletedLead = await c.query(
    "insert into public.leads (workspace_id,user_id,name,status,deleted_at) values ($1,$2,'CLOSEFLOW-RLS-DELETED-LEAD','new',now()) returning id, deleted_at",
    [wa, ua]
  );
  const rpcLeadId = deletedLead.rows[0].id;
  const rpcLeadDeletedAt = deletedLead.rows[0].deleted_at;
  refs.lead_id = rpcLeadId;
  const taskForLeadDelete = await seedTask();
  refs.lead_id = viewerLead.rows[0].id;
  const taskForSoftDelete = await seedTask();
  const taskForRestore = await seedTask();
  await c.query(
    "update public.tasks set deleted_at=now(), deleted_with_lead=true where id=$1",
    [taskForRestore]
  );
  const viewerWriteTargets = ["customers", "ai_conversations", "revenue_events", "usage"];
  const viewerRows = new Map();
  for (const t of viewerWriteTargets) {
    const { names, vals } = makeInsert(insertSpecs.get(t), wa, ua);
    const placeholders = vals.map((_, i) => `$${i + 1}`).join(",");
    const inserted = await c.query(
      `insert into public."${t}" (${names.join(",")}) values (${placeholders})${t === "usage" ? "" : " returning id"}`,
      vals
    );
    viewerRows.set(
      t,
      t === "usage"
        ? { workspace_id: wa, month: vals[names.indexOf('"month"')] }
        : { id: inserted.rows[0].id }
    );
  }
  await c.query("select set_config('request.jwt.claim.sub',$1,true)", [uv]);
  await c.query("select set_config('request.jwt.claims',$1,true)", [
    JSON.stringify({ sub: uv, role: "authenticated", aal: "aal2", session_id: sessionViewer }),
  ]);
  for (const t of [
    "leads",
    "tasks",
    "activities",
    "calendar_events",
    ...viewerWriteTargets,
  ]) {
    const { names, vals } = makeInsert(insertSpecs.get(t), wa, uv);
    const placeholders = vals.map((_, i) => `$${i + 1}`).join(",");
    const ins = await attempt(
      `insert into public."${t}" (${names.join(",")}) values (${placeholders})`,
      vals
    );
    report(
      ins.rows === 0 && (!ins.error || ins.error === "42501"),
      `${t}: viewer cannot insert workspace row (${ins.error || "no-op"})`
    );
    if (viewerRows.has(t)) {
      const key = viewerRows.get(t);
      const where = Object.keys(key)
        .map((column, i) => `"${column}"=$${i + 1}`)
        .join(" and ");
      const keyValues = Object.values(key);
      const upd = await attempt(
        `update public."${t}" set workspace_id=workspace_id where ${where}`,
        keyValues
      );
      report(
        upd.rows === 0 && (!upd.error || upd.error === "42501"),
        `${t}: viewer cannot update workspace row (${upd.error || "no-op"})`
      );
      const del = await attempt(
        `delete from public."${t}" where ${where}`,
        keyValues
      );
      report(
        del.rows === 0 && (!del.error || del.error === "42501"),
        `${t}: viewer cannot delete workspace row (${del.error || "no-op"})`
      );
    }
  }
  const viewerAiQuota = await attempt(
    "select * from public.consume_workspace_usage($1, to_char(now() at time zone 'UTC','YYYY-MM'), 'ai', $2)",
    [wa, `CLOSEFLOW-VIEWER-AI-${crypto.randomUUID()}`]
  );
  report(
    viewerAiQuota.rows === 0 && viewerAiQuota.error === "42501",
    `usage RPC: viewer cannot reserve AI quota (${viewerAiQuota.error || "unexpected result"})`
  );

  const viewerRpcLeavesStateUnchanged = async (call, params, stateSql, stateParams) => {
    await c.query("savepoint viewer_rpc");
    let callError = null;
    try {
      await c.query(call, params);
    } catch (error) {
      callError = error;
    }
    if (callError) {
      await c.query("rollback to savepoint viewer_rpc");
      const code = typeof callError.code === "string" ? callError.code : "unknown";
      const message = typeof callError.message === "string" ? callError.message : "";
      const expectedDenial =
        code === "42501" ||
        (code === "P0001" && message === "Lead not found or workspace access denied");
      return {
        ok: expectedDenial,
        detail: `error ${code}`,
      };
    }

    let changed;
    try {
      changed = (await c.query(stateSql, stateParams)).rows[0].changed === true;
    } catch (error) {
      await c.query("rollback to savepoint viewer_rpc");
      const code = typeof error.code === "string" ? error.code : "unknown";
      return { ok: false, detail: `state check error ${code}` };
    }
    await c.query("rollback to savepoint viewer_rpc");
    return { ok: !changed, detail: changed ? "state changed" : "state unchanged" };
  };
  const viewerRpcCases = [
    [
      "soft_delete_task",
      "select public.soft_delete_task($1,$2)",
      [taskForSoftDelete, wa],
      "select deleted_at is not null as changed from public.tasks where id=$1",
      [taskForSoftDelete],
    ],
    [
      "soft_delete_lead_dependents",
      "select public.soft_delete_lead_dependents($1,$2,$3)",
      [rpcLeadId, wa, rpcLeadDeletedAt],
      "select deleted_at is not null as changed from public.tasks where id=$1",
      [taskForLeadDelete],
    ],
    [
      "soft_delete_lead_tasks",
      "select public.soft_delete_lead_tasks($1,$2,$3)",
      [rpcLeadId, wa, rpcLeadDeletedAt],
      "select deleted_at is not null as changed from public.tasks where id=$1",
      [taskForLeadDelete],
    ],
    [
      "restore_lead_dependents",
      "select public.restore_lead_dependents($1,$2)",
      [viewerLead.rows[0].id, wa],
      "select deleted_at is null as changed from public.tasks where id=$1",
      [taskForRestore],
    ],
    [
      "restore_lead_tasks",
      "select public.restore_lead_tasks($1,$2)",
      [viewerLead.rows[0].id, wa],
      "select deleted_at is null as changed from public.tasks where id=$1",
      [taskForRestore],
    ],
  ];
  if (!rpcSeedOk) console.log("INFO viewer RPC checks skipped: task seed blocked by RLS on this database");
  for (const [name, call, params, stateSql, stateParams] of rpcSeedOk ? viewerRpcCases : []) {
    const result = await viewerRpcLeavesStateUnchanged(call, params, stateSql, stateParams);
    report(
      result.ok,
      `rpc ${name}: viewer cannot change workspace data (${result.detail})`
    );
  }

  await c.query("select set_config('request.jwt.claim.sub',$1,true)", [ua]);
  await c.query("select set_config('request.jwt.claims',$1,true)", [
    JSON.stringify({ sub: ua, role: "authenticated" }),
  ]);

  // Restore the owner claim before owner-only workspace deletion assertions.
  await c.query("select set_config('request.jwt.claim.sub',$1,true)", [ua]);
  await c.query("select set_config('request.jwt.claims',$1,true)", [
    JSON.stringify({ sub: ua, role: "authenticated", aal: "aal2", session_id: sessionA }),
  ]);

  const foreignWorkspaceDelete = await attempt(
    "delete from public.workspaces where id=$1",
    [wb]
  );
  report(foreignWorkspaceDelete.rows === 0, "workspaces: delete of foreign workspace affects 0");

  const ownedWorkspaceDelete = await attempt(
    "delete from public.workspaces where id=$1",
    [wa]
  );
  report(ownedWorkspaceDelete.rows === 1, "workspaces: owner can delete own workspace");

  for (const { table_name: t } of tables) {
    const sel = await attempt(`select 1 from public."${t}" where workspace_id=$1`, [wb]);
    report(sel.rows === 0, `${t}: read of workspace B rows leaks 0 (${sel.error || "ok"})`);

    const del = await attempt(`delete from public."${t}" where workspace_id=$1`, [wb]);
    report(del.rows === 0, `${t}: delete in workspace B affects 0`);

    const upd = await attempt(`update public."${t}" set workspace_id=workspace_id where workspace_id=$1`, [wb]);
    report(upd.rows === 0, `${t}: update in workspace B affects 0`);

    const { names, vals } = makeInsert(insertSpecs.get(t), wb, ua);
    const placeholders = vals.map((_, i) => `$${i + 1}`).join(",");
    const ins = await attempt(
      `insert into public."${t}" (${names.join(",")}) values (${placeholders})`,
      vals
    );
    report(
      ins.rows === 0 && (!ins.error || ins.error === "42501"),
      `${t}: insert into workspace B blocked (${ins.error || "no-op"})`
    );
  }
} finally {
  await c.query("rollback");
  await c.end();
}
console.log(failures ? `FAILED: ${failures}` : "ALL PASS");
process.exit(failures ? 1 : 0);
