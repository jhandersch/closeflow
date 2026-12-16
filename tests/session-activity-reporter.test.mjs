import assert from "node:assert/strict";
import test from "node:test";
import { createSessionActivityReporter } from "../src/lib/sessionActivityReporter.ts";

test("reports are coalesced and throttled after a successful report", async () => {
  let time = 0;
  let calls = 0;
  const reporter = createSessionActivityReporter({
    now: () => time, intervalMs: 100,
    send: async () => { calls++; return "active"; },
  });
  assert.deepEqual(await Promise.all([reporter.report(), reporter.report()]), ["active", "active"]);
  time = 99;
  assert.equal(await reporter.report(), "active");
  assert.equal(calls, 1);
  time = 100;
  assert.equal(await reporter.report(), "active");
  assert.equal(calls, 2);
});

test("an unavailable server can be retried and an expired session stays expired", async () => {
  let calls = 0;
  let time = 0;
  const reporter = createSessionActivityReporter({
    now: () => time, intervalMs: 100,
    send: async () => { if (++calls === 1) throw new Error("offline"); return "expired"; },
  });
  assert.equal(await reporter.report(), "unavailable");
  time = 4999;
  assert.equal(await reporter.report(), "unavailable");
  assert.equal(calls, 1);
  time = 5000;
  assert.equal(await reporter.report(), "expired");
  assert.equal(await reporter.report(), "expired");
  assert.equal(calls, 2);
});
