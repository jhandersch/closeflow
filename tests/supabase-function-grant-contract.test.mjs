import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("organization RLS helper functions are not executable by anonymous clients", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261111100000_restrict_organization_rls_helper_grants.sql", import.meta.url),
    "utf8",
  );
  assert.match(migration, /revoke all on function public\.is_organization_member\(uuid\) from public, anon/);
  assert.match(migration, /revoke all on function public\.is_organization_manager\(uuid\) from public, anon/);
  assert.match(migration, /grant execute on function public\.is_organization_member\(uuid\) to authenticated/);
  assert.match(migration, /grant execute on function public\.is_organization_manager\(uuid\) to authenticated/);
});

test("legacy organization RPCs are removed from the authenticated API surface", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261130100000_disable_legacy_organization_api.sql", import.meta.url),
    "utf8",
  );

  assert.match(migration, /revoke all on function public\.is_organization_member\(uuid\)\s+from public, anon, authenticated/i);
  assert.match(migration, /revoke all on function public\.is_organization_manager\(uuid\)\s+from public, anon, authenticated/i);
  assert.match(migration, /revoke all on function public\.create_organization_invite\(uuid, text, text, integer\)\s+from public, anon, authenticated/i);
  assert.match(migration, /revoke all on function public\.accept_organization_invite\(uuid, text, text, text\)\s+from public, anon, authenticated/i);
  assert.match(
    migration,
    /revoke all privileges on table[\s\S]*?from public, anon, authenticated/i,
  );
});

test("unused legacy onboarding workspace RPC is removed from browser roles", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261203130000_revoke_legacy_onboarding_workspace_rpc.sql", import.meta.url),
    "utf8",
  );

  assert.match(
    migration,
    /revoke all on function public\.create_onboarding_workspace\(text, text, text, text\)\s+from public, anon, authenticated/i,
  );
});

test("audit log grants are append/read-only and anonymous access is revoked", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261204232738_restrict_audit_log_table_privileges.sql", import.meta.url),
    "utf8",
  );

  assert.match(
    migration,
    /revoke all privileges on table public\.audit_logs\s+from public, anon, authenticated, service_role/i,
  );
  assert.match(
    migration,
    /grant select, insert on table public\.audit_logs\s+to authenticated, service_role/i,
  );
  assert.doesNotMatch(migration, /grant\s+(?:all|[^;]*(?:update|delete|truncate))/i);
});

test("clean local migration runner seeds pre-history functions before their grant migration", async () => {
  const runner = await readFile(new URL("../supabase/local-test/apply-local.mjs", import.meta.url), "utf8");
  const fixture = await readFile(new URL("../supabase/local-test/legacy-onboarding-workspace.sql", import.meta.url), "utf8");

  assert.match(runner, /20261112100000_restrict_remaining_function_grants\.sql/);
  assert.match(runner, /legacy-onboarding-workspace\.sql/);
  assert.match(fixture, /create or replace function public\.create_onboarding_workspace/i);
  assert.match(fixture, /create or replace function public\.update_updated_at_column/i);
  assert.match(fixture, /new\.updated_at = now\(\)/i);
  assert.match(fixture, /LOCAL TEST ONLY/i);
});

test("workspace RLS and application functions are not executable by anonymous clients", async () => {
  const workspaceMigration = await readFile(
    new URL("../supabase/migrations/20261109221000_restrict_workspace_rls_helper_grants.sql", import.meta.url),
    "utf8",
  );
  const remainingMigration = await readFile(
    new URL("../supabase/migrations/20261112100000_restrict_remaining_function_grants.sql", import.meta.url),
    "utf8",
  );

  assert.match(workspaceMigration, /revoke all on function public\.is_workspace_member\(uuid\) from public, anon/);
  assert.match(workspaceMigration, /revoke all on function public\.is_workspace_manager\(uuid\) from public, anon/);
  assert.match(workspaceMigration, /grant execute on function public\.is_workspace_member\(uuid\) to authenticated/);
  assert.match(workspaceMigration, /grant execute on function public\.is_workspace_manager\(uuid\) to authenticated/);

  assert.match(remainingMigration, /revoke all on function public\.can_write_workspace\(uuid\) from public, anon/);
  assert.match(
    remainingMigration,
    /revoke all on function public\.create_onboarding_workspace\(text, text, text, text\) from public, anon/,
  );
  assert.match(remainingMigration, /revoke all on function public\.update_updated_at_column\(\) from public, anon/);
  assert.match(remainingMigration, /grant execute on function public\.can_write_workspace\(uuid\) to authenticated/);
  assert.match(
    remainingMigration,
    /grant execute on function public\.create_onboarding_workspace\(text, text, text, text\) to authenticated/,
  );
  assert.match(remainingMigration, /grant execute on function public\.update_updated_at_column\(\) to authenticated/);
});

test("timestamp trigger pins its function search path to trusted schemas", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261203120000_harden_update_timestamp_search_path.sql", import.meta.url),
    "utf8",
  );

  assert.match(
    migration,
    /alter function public\.update_updated_at_column\(\)\s+set search_path = pg_catalog, pg_temp;/i,
  );
  assert.doesNotMatch(migration, /create or replace function/i);
});

test("privileged workspace invite RPC requires AAL2 at the database boundary", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261202100000_require_active_session_for_privileged_access.sql", import.meta.url),
    "utf8",
  );

  const start = migration.indexOf("create or replace function public.create_workspace_invite_with_limit");
  const end = migration.indexOf("revoke all on function public.create_workspace_invite_with_limit", start);
  assert.ok(start >= 0 && end > start, "Expected the privileged invite RPC and its grant block");
  const rpc = migration.slice(start, end);
  assert.match(rpc, /if not public\.has_active_aal2_session\(\) then[\s\S]*?using errcode = '42501'/i);
  assert.match(migration.slice(end), /grant execute on function public\.create_workspace_invite_with_limit[\s\S]*?to authenticated/i);
});

test("workspace import lock RPCs require write access, not membership alone", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261209224756_require_write_role_for_workspace_import_locks.sql", import.meta.url),
    "utf8",
  );

  for (const name of ["acquire_workspace_import_lock", "release_workspace_import_lock"]) {
    const start = migration.indexOf(`function public.${name}(`);
    const end = migration.indexOf("$$;", start);
    assert.ok(start >= 0 && end > start, `Expected ${name} to be replaced`);
    assert.match(migration.slice(start, end), /not public\.can_write_workspace\(p_workspace_id\)/i);
  }
});

test("unused task-only lead RPCs are removed from browser roles", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261203150000_revoke_unused_task_only_lead_rpcs.sql", import.meta.url),
    "utf8",
  );

  assert.match(
    migration,
    /revoke all on function public\.soft_delete_lead_tasks\(uuid, uuid, timestamptz\)\s+from public, anon, authenticated/i,
  );
  assert.match(
    migration,
    /revoke all on function public\.restore_lead_tasks\(uuid, uuid\)\s+from public, anon, authenticated/i,
  );
  assert.doesNotMatch(migration, /grant execute/i);
});

test("viewer read-only migration keeps CRM writes behind workspace write access", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261118120000_enforce_viewer_read_only_contract.sql", import.meta.url),
    "utf8",
  );

  for (const table of ["customers", "ai_conversations", "revenue_events", "usage"]) {
    const legacyWritePolicy =
      table === "customers" ? "customers_member_mutation" : `${table}_member_access`;
    assert.match(
      migration,
      new RegExp(`drop policy if exists ${legacyWritePolicy} on public\\.${table};`, "i"),
    );
    assert.match(
      migration,
      new RegExp(
        `create policy ${table}_member_select on public\\.${table} for select\\s+using \\(public\\.is_workspace_member\\(workspace_id\\)\\);`,
        "i",
      ),
    );
    assert.match(
      migration,
      new RegExp(
        `create policy ${table}_member_insert on public\\.${table} for insert\\s+with check \\(public\\.can_write_workspace\\(workspace_id\\)\\);`,
        "i",
      ),
    );
    assert.match(
      migration,
      new RegExp(
        `create policy ${table}_member_update on public\\.${table} for update\\s+using \\(public\\.can_write_workspace\\(workspace_id\\)\\)\\s+with check \\(public\\.can_write_workspace\\(workspace_id\\)\\);`,
        "i",
      ),
    );
    assert.match(
      migration,
      new RegExp(
        `create policy ${table}_member_delete on public\\.${table} for delete\\s+using \\(public\\.can_write_workspace\\(workspace_id\\)\\);`,
        "i",
      ),
    );
  }

  assert.match(
    migration,
    /revoke all on function public\.consume_workspace_usage\(uuid, text, text, text\)\s+from public, anon;/i,
  );
  assert.match(
    migration,
    /grant execute on function public\.consume_workspace_usage\(uuid, text, text, text\)\s+to authenticated;/i,
  );
  assert.match(
    migration,
    /if p_bucket = 'ai' and not public\.can_write_workspace\(p_workspace_id\) then\s+raise exception[\s\S]*?using errcode = '42501';/i,
  );

  for (const name of [
    "soft_delete_lead_dependents",
    "restore_lead_dependents",
    "soft_delete_lead_tasks",
    "restore_lead_tasks",
  ]) {
    const functionStart = migration.search(
      new RegExp(`create or replace function public\\.${name}\\(`, "i"),
    );
    assert.notEqual(functionStart, -1, `${name} function exists`);
    const functionEnd = migration.indexOf("\n$$;", functionStart);
    assert.notEqual(functionEnd, -1, `${name} function has a complete body`);
    const functionSql = migration.slice(functionStart, functionEnd);
    assert.match(functionSql, /security definer/i);
    assert.match(functionSql, /auth\.uid\(\) is null or not public\.can_write_workspace\(p_workspace_id\)/i);
    assert.match(
      functionSql,
      /not exists\s*\(\s*select 1 from public\.leads\s+where id = p_lead_id and workspace_id = p_workspace_id/i,
    );
  }

  const softDeleteTaskStart = migration.search(
    /create or replace function public\.soft_delete_task\(/i,
  );
  assert.notEqual(softDeleteTaskStart, -1, "soft_delete_task function exists");
  const softDeleteTaskEnd = migration.indexOf("\n$$;", softDeleteTaskStart);
  assert.notEqual(softDeleteTaskEnd, -1, "soft_delete_task function has a complete body");
  const softDeleteTaskSql = migration.slice(softDeleteTaskStart, softDeleteTaskEnd);
  assert.match(softDeleteTaskSql, /security definer/i);
  assert.match(softDeleteTaskSql, /auth\.uid\(\) is null/i);
  assert.match(softDeleteTaskSql, /public\.can_write_workspace\(p_workspace_id\)/i);
});
