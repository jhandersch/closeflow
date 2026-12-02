// Local-only negative tests for service-role cron endpoints.
// The server must use a throwaway CRON_SECRET; this test never sends it.
import assert from "node:assert/strict";

const { BASE_URL, CLOSEFLOW_LOCAL_DB } = process.env;
if (CLOSEFLOW_LOCAL_DB !== "1") {
  throw new Error("Set CLOSEFLOW_LOCAL_DB=1; this test targets only a loopback app.");
}
if (!BASE_URL || !["127.0.0.1", "localhost"].includes(new URL(BASE_URL).hostname)) {
  throw new Error("Refusing to run against a non-loopback target.");
}

const paths = [
  "/api/cron/alerts",
  "/api/cron/automations",
  "/api/cron/notifications",
  "/api/cron/audit-log-retention",
];

for (const path of paths) {
  const missing = await fetch(new URL(path, BASE_URL));
  assert.equal(missing.status, 401, `${path} must reject missing authorization`);

  const wrong = await fetch(new URL(path, BASE_URL), {
    headers: { authorization: `Bearer ${"x".repeat(32)}` },
  });
  assert.equal(wrong.status, 401, `${path} must reject wrong authorization`);
  console.log(`PASS ${path} rejects missing and invalid cron credentials`);
}

console.log("ALL PASS (8 unauthorized requests; no cron job executed)");
