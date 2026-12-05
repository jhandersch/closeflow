import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("shared rate-limit threshold event stores endpoint category, not the full key", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261205001734_audit_rate_limit_thresholds.sql", import.meta.url),
    "utf8",
  );

  assert.match(migration, /if v_hits = p_limit \+ 1 then/);
  assert.match(migration, /'api\.rate_limit\.exceeded'/);
  assert.match(migration, /split_part\(p_key, ':', 1\)[\s\S]*split_part\(p_key, ':', 2\)/);
  assert.match(migration, /'limit', p_limit[\s\S]*'window_seconds', p_window_seconds/);
  assert.doesNotMatch(migration, /'key'\s*,\s*p_key|details[\s\S]*p_key\s*\)/i);
  assert.match(migration, /revoke all on function public\.check_rate_limit[\s\S]*from public, anon, authenticated/);
  assert.match(migration, /grant execute on function public\.check_rate_limit[\s\S]*to service_role/);
});
