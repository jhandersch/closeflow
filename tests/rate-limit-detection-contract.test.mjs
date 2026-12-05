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
  assert.match(migration, /'api\.rate_limit\.burst_detected'/);
  assert.match(migration, /split_part\(p_key, ':', 1\)[\s\S]*split_part\(p_key, ':', 2\)/);
  assert.match(migration, /'limit', p_limit[\s\S]*'window_seconds', p_window_seconds/);
  assert.doesNotMatch(migration, /'key'\s*,\s*p_key|details[\s\S]*p_key\s*\)/i);
  assert.match(migration, /revoke all on function public\.check_rate_limit[\s\S]*from public, anon, authenticated/);
  assert.match(migration, /grant execute on function public\.check_rate_limit[\s\S]*to service_role/);
});

test("rate-limit anomaly detection correlates categories once per window without bucket keys", async () => {
  const migration = await readFile(
    new URL("../supabase/migrations/20261205001734_audit_rate_limit_thresholds.sql", import.meta.url),
    "utf8",
  );

  assert.match(migration, /pg_advisory_xact_lock\(pg_catalog\.hashtextextended\(v_category, 0\)\)/);
  assert.match(migration, /v_recent_exceedances >= 10/);
  assert.match(migration, /created_at >= now\(\) - interval '15 minutes'/);
  assert.match(migration, /'threshold', 10[\s\S]*'window_seconds', 900[\s\S]*'observed_buckets', v_recent_exceedances/);
  assert.doesNotMatch(migration, /'bucket_key'\s*,\s*p_key|'user_id'\s*,\s*[^\n]*p_key|'ip'\s*,\s*[^\n]*p_key/i);
});
