// Rolled-back leak check against real production data: anon and an unrelated
// authenticated user must see no rows outside their own disposable workspace,
// in every public table (including tables without workspace_id).
import pg from "pg";
import { verifiedPostgresTls } from "./lib/verified-postgres-tls.mjs";
import fs from "node:fs";
import crypto from "node:crypto";

// CLOSEFLOW_LOCAL_DB=1 targets only the local Supabase stack and never reads .env.local.
const useLocal = process.env.CLOSEFLOW_LOCAL_DB === "1";
const allowRemote = process.env.CLOSEFLOW_ALLOW_REMOTE_RLS_TEST === "YES";
if (!useLocal && !allowRemote) {
  throw new Error(
    "Refusing remote RLS leak check. Set CLOSEFLOW_LOCAL_DB=1 for local Supabase or explicitly set CLOSEFLOW_ALLOW_REMOTE_RLS_TEST=YES for an authorized remote test.",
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
  const ua = crypto.randomUUID();
  const sessionA = crypto.randomUUID();
  const wa = crypto.randomUUID();
  await c.query(
    "insert into auth.users (id, instance_id, aud, role, email) values ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2)",
    [ua, `closeflow-leak-${ua}@example.invalid`]
  );
  await c.query("insert into auth.sessions (id,user_id,aal) values ($1,$2,'aal2')", [sessionA, ua]);
  await c.query(
    "insert into public.workspaces (id, name, owner_id, plan) values ($1,'CLOSEFLOW-LEAK-A',$2,'free')",
    [wa, ua]
  );
  await c.query(
    "insert into public.workspace_members (workspace_id, user_id, role) values ($1,$2,'owner') on conflict do nothing",
    [wa, ua]
  );

  const { rows: tables } = await c.query(`
    select c.relname as t,
      exists(select 1 from information_schema.columns i where i.table_schema='public' and i.table_name=c.relname and i.column_name='workspace_id') as ws
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r' order by 1`);

  if (useLocal) {
    // Fill every table with a row owned by a second, unrelated tenant so the check is not vacuous.
    const ub = crypto.randomUUID();
    const wb = crypto.randomUUID();
    await c.query(
      "insert into auth.users (id, instance_id, aud, role, email) values ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2)",
      [ub, `closeflow-leak-${ub}@example.invalid`]
    );
    await c.query("insert into public.workspaces (id, name, owner_id, plan) values ($1,'CLOSEFLOW-LEAK-B',$2,'free')", [wb, ub]);
    await c.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1,$2,'owner') on conflict do nothing", [wb, ub]);

    const { rows: cols } = await c.query(`
      select table_name t, column_name col, data_type dt, is_nullable = 'NO' as notnull, column_default is not null as hasdef, is_generated, is_identity
      from information_schema.columns where table_schema='public' order by table_name, ordinal_position`);
    const { rows: fks } = await c.query(`
      select cl.relname t, a.attname col, nf.nspname rns, cf.relname rt, af.attname rcol
      from pg_constraint k
      join pg_class cl on cl.oid = k.conrelid join pg_namespace n on n.oid = cl.relnamespace
      join pg_class cf on cf.oid = k.confrelid join pg_namespace nf on nf.oid = cf.relnamespace
      join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
      join pg_attribute af on af.attrelid = k.confrelid and af.attnum = k.confkey[1]
      where k.contype = 'f' and n.nspname = 'public' and array_length(k.conkey, 1) = 1`);
    const fkOf = new Map(fks.map((f) => [`${f.t}.${f.col}`, f]));
    const literal = (dt) =>
      ({ uuid: () => crypto.randomUUID(), text: () => "leak-seed", "character varying": () => "leak-seed", integer: () => 0, bigint: () => 0, numeric: () => 0, "double precision": () => 0, boolean: () => false, "timestamp with time zone": () => new Date(), date: () => new Date(), jsonb: () => "{}", json: () => "{}", ARRAY: () => "{}" })[dt]?.() ?? null;
    const hints = {
      "platform_access_events.action": "suspended",
      "platform_access_events.reason": "offboarding",
      "organization_audit_events.event_type": "invite_created",
      "security_events.event_type": "mfa.recovery.started",
      "organization_invites.role": "Sales",
      "organization_members.role": "Sales",
      "user_integrations.provider": "google",
      "user_integrations.encrypted_credentials": "synthetic-rls-fixture",
      "workspace_invites.role": "member",
      "revenue_events.type": "won",
      "usage_events.bucket": "ai",
    };
    const skip = new Set(["workspaces", "workspace_members"]);
    const pending = new Set(tables.map((x) => x.t).filter((t) => !skip.has(t)));
    const seeded = new Set();
    for (let pass = 0; pass < 6 && pending.size; pass++) {
      for (const t of [...pending]) {
        const own = cols.filter((x) => x.t === t && !x.is_generated?.startsWith?.("ALWAYS") && x.is_identity !== "YES");
        const names = [];
        const vals = [];
        let ok = true;
        for (const col of own) {
          const isOwnerCol = ["workspace_id", "user_id"].includes(col.col);
          // Keep the foreign fixture account active while seeding its integrations.
          const restoredFixture = t === "account_access_suspensions" && col.col === "resumed_at";
          if (!col.notnull && !isOwnerCol && !restoredFixture) continue;
          if (col.hasdef && !isOwnerCol) continue;
          const fk = fkOf.get(`${t}.${col.col}`);
          let v;
          if (restoredFixture) v = new Date();
          else if (col.col === "workspace_id") v = wb;
          else if (hints[`${t}.${col.col}`] !== undefined) v = hints[`${t}.${col.col}`];
          else if (fk && fk.rns === "auth") v = ub;
          else if (fk && fk.rt === "workspaces") v = wb;
          else if (fk) {
            const hasWs = cols.some((x) => x.t === fk.rt && x.col === "workspace_id");
            const r = await c.query(
              `select "${fk.rcol}" v from public."${fk.rt}" ${hasWs ? `where workspace_id = $1` : ""} limit 1`,
              hasWs ? [wb] : []
            );
            if (!r.rows.length) { ok = false; break; }
            v = r.rows[0].v;
          } else v = literal(col.dt);
          if (v === null) { ok = false; break; }
          names.push(`"${col.col}"`);
          vals.push(v);
        }
        if (!ok || !names.length) continue;
        await c.query("savepoint seed");
        try {
          await c.query(`insert into public."${t}" (${names.join(",")}) values (${vals.map((_, i) => `$${i + 1}`).join(",")})`, vals);
          await c.query("release savepoint seed");
          pending.delete(t);
          seeded.add(t);
        } catch (e) {
          await c.query("rollback to savepoint seed");
          if (pass === 5) console.log(`INFO could not seed ${t}: ${e.message.slice(0, 90)}`);
        }
      }
    }
    console.log(`INFO seeded foreign-tenant rows in ${seeded.size}/${tables.length - skip.size} tables; unseeded: ${[...pending].join(", ") || "none"}`);
    report(
      pending.size === 0,
      `foreign-tenant fixture rows seeded in every public table (${seeded.size}/${tables.length - skip.size})`
    );
  }

  // Totals as superuser, to show the check is not vacuous.
  const totals = {};
  for (const { t } of tables) {
    totals[t] = Number((await c.query(`select count(*) n from public."${t}"`)).rows[0].n);
  }

  const count = async (t, ws) => {
    await c.query("savepoint x");
    try {
      const scopedId = t === "workspaces" ? wa : t === "profiles" ? ua : null;
      const where = ws
        ? `where workspace_id is distinct from $1`
        : scopedId
          ? `where id is distinct from $1`
          : "";
      const r = await c.query(
        `select count(*) n from public."${t}" ${where}`,
        ws ? [wa] : scopedId ? [scopedId] : []
      );
      await c.query("release savepoint x");
      return Number(r.rows[0].n);
    } catch (e) {
      await c.query("rollback to savepoint x");
      return `error:${e.code}`;
    }
  };

  for (const role of ["anon", "authenticated"]) {
    await c.query(`set local role ${role}`);
    await c.query("select set_config('request.jwt.claim.sub',$1,true)", [
      role === "anon" ? "" : ua,
    ]);
    await c.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify(
        role === "anon" ? { role: "anon" } : { sub: ua, role: "authenticated", aal: "aal2", session_id: sessionA }
      ),
    ]);

    for (const { t, ws } of tables) {
      const n = await count(t, ws);
      const ok = n === 0 || n === "error:42501";
      report(ok, `${role} ${t}: foreign rows visible=${n} (total in table=${totals[t]})`);
    }
    await c.query("reset role");
  }
  const nonEmpty = tables.filter((x) => totals[x.t] > 0).length;
  console.log(`INFO tables with real rows (meaningful checks): ${nonEmpty}/${tables.length}`);
} finally {
  await c.query("rollback");
  await c.end();
}
console.log(failures ? `FAILED: ${failures}` : "ALL PASS");
process.exit(failures ? 1 : 0);
