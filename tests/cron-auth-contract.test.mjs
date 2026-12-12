import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("all scheduled cron routes fail closed and compare secrets safely", async () => {
  const routes = [
    ["/api/cron/alerts", "../src/app/api/cron/alerts/route.ts"],
    ["/api/cron/automations", "../src/app/api/cron/automations/route.ts"],
    ["/api/cron/notifications", "../src/app/api/cron/notifications/route.ts"],
    ["/api/cron/audit-log-retention", "../src/app/api/cron/audit-log-retention/route.ts"],
  ];
  const vercel = JSON.parse(
    await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
  );
  const configuredPaths = vercel.crons
    .map((cron) => new URL(cron.path, "https://closeflow.invalid").pathname)
    .sort();
  assert.deepEqual(
    configuredPaths,
    routes.map(([path]) => path).sort(),
    "Every scheduled cron must have a fail-closed authorization contract",
  );

  const sources = await Promise.all(
    routes.map(([, file]) => readFile(new URL(file, import.meta.url), "utf8")),
  );
  for (const source of sources) {
    assert.match(source, /process\.env\.CRON_SECRET/);
    assert.match(source, /if \(!secret\) return false/);
    assert.match(source, /timingSafeEqual/);
    assert.match(source, /actual\.length === expected\.length/);
    assert.match(source, /status: 401/);
  }
});
