import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("operator alerts aggregate critical security events and fail visibly on delivery gaps", async () => {
  const route = await readFile(new URL("../src/app/api/cron/alerts/route.ts", import.meta.url), "utf8");
  assert.match(route, /from\("security_events"\)/);
  assert.match(route, /mfa\.recovery\.factor_reset_failed/);
  assert.match(route, /api\.rate_limit\.burst_detected/);
  assert.match(route, /select\("event_type, created_at"\)/);
  assert.match(route, /detectCriticalSecurityActivity/);
  assert.match(route, /if \(!to\)[\s\S]*status: 503/);
  assert.match(route, /catch \{[\s\S]*Alert delivery failed[\s\S]*status: 503/);
  assert.doesNotMatch(route, /select\([^\n]*(actor_user_id|details)/);
});
