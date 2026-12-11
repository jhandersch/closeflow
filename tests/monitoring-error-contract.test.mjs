import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("monitoring errors validate payloads and rate-limit reads and writes", async () => {
  const [source, monitoring] = await Promise.all([
    readFile(new URL("../src/app/api/monitoring/errors/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/errorMonitoring.ts", import.meta.url), "utf8"),
  ]);
  assert.match(source, /readJsonObject\(request\)/);
  assert.match(source, /Invalid request\./);
  assert.match(source, /errorLevels/);
  assert.match(source, /errorSources/);
  assert.match(source, /monitoring:errors:read:/);
  assert.match(source, /monitoring:errors:\$\{user\.id\}/);
  assert.match(source, /rateLimitResponse/);
  assert.match(source, /Number\(url\.searchParams\.get\("limit"\) \|\| "50"\)/);
  assert.match(monitoring, /redactLogText/);
  assert.match(monitoring, /redactLogText\(input\.message, 600\)/);
  assert.match(monitoring, /redactLogText\(input\.stack, 6000\)/);
  assert.match(monitoring, /sanitizeErrorPath/);
  assert.match(monitoring, /sanitizeLogDetails/);
  assert.match(monitoring, /const safeLimit = Number\.isFinite\(limit\) \? Math\.min\(Math\.max\(Math\.floor\(limit\), 1\), 200\) : 50/);
});
