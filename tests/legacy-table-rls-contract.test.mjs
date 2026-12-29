import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const migrationUrl = new URL(
  "../supabase/migrations/20261215051424_secure_legacy_table_api_grants.sql",
  import.meta.url,
);

test("meeting rows are scoped by workspace membership and write role", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /revoke all on table public\.meetings from public, anon, authenticated/i);
  assert.match(migration, /grant select, insert, delete on table public\.meetings to authenticated/i);
  assert.match(migration, /create policy meetings_member_select[\s\S]*?public\.is_workspace_member\(l\.workspace_id\)/i);
  assert.match(migration, /create policy meetings_member_insert[\s\S]*?user_id = auth\.uid\(\)[\s\S]*?public\.can_write_workspace\(l\.workspace_id\)/i);
  assert.match(migration, /create policy meetings_member_delete[\s\S]*?public\.can_write_workspace\(l\.workspace_id\)/i);
  assert.doesNotMatch(migration, /create policy meetings_member_update/i);
});

test("lead-score persistence is insert-only and limited to writable workspaces", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /revoke all on table public\.lead_scores from public, anon, authenticated/i);
  assert.match(migration, /grant insert on table public\.lead_scores to authenticated/i);
  assert.match(migration, /create policy lead_scores_member_insert[\s\S]*?public\.can_write_workspace\(l\.workspace_id\)/i);
  assert.doesNotMatch(migration, /create policy lead_scores_member_select/i);
  assert.doesNotMatch(migration, /grant [^;]*\b(select|update|delete)\b[^;]*lead_scores/i);
});

test("unused legacy tables lose direct Data API grants without affecting server-role grants", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  for (const table of [
    "ai_generations",
    "lead_memory",
    "notes",
    "rate_limit_buckets",
    "team_members",
    "user_integrations",
    "workspace_import_locks",
  ]) {
    assert.match(migration, new RegExp(`'${table}'`));
  }
  assert.match(migration, /revoke all on table public\.%I from public, anon, authenticated/i);
  assert.doesNotMatch(migration, /revoke all on table public\.%I[^;]*service_role/i);
});

test("AI lead-score API fails closed when recording the authorized score fails", async () => {
  const route = await readFile(new URL("../src/app/api/ai/lead-score/route.ts", import.meta.url), "utf8");
  assert.match(route, /const \{ error: scoreError \} = await supabase\.from\("lead_scores"\)\.insert/);
  assert.match(route, /if \(scoreError\)[\s\S]*?return NextResponse\.json\(\{ error: "Could not save lead score\." \}, \{ status: 503 \}\)/);
});
