import assert from "node:assert/strict";
import test from "node:test";
import { createSessionIdleMonitor } from "../src/lib/sessionIdleMonitor.ts";

function fixture() {
  let time = 0;
  let timeouts = 0;
  let pending = null;
  const monitor = createSessionIdleMonitor({
    timeoutMs: 100,
    now: () => time,
    schedule: (delay, callback) => {
      const task = { at: time + delay, callback };
      pending = task;
      return () => { if (pending === task) pending = null; };
    },
    onTimeout: () => { timeouts++; },
  });
  return {
    monitor,
    advance: (ms) => { time += ms; },
    runTimer: () => { const task = pending; pending = null; task?.callback(); },
    get pending() { return pending; },
    get timeouts() { return timeouts; },
  };
}

test("activity extends the deadline without scheduling a timer for every event", () => {
  const f = fixture();
  f.advance(60);
  f.monitor.activity();
  f.advance(40);
  f.runTimer();
  assert.equal(f.timeouts, 0);
  assert.equal(f.pending.at, 160);
  f.advance(60);
  f.runTimer();
  assert.equal(f.timeouts, 1);
  assert.equal(f.pending, null);
});

test("a delayed browser interaction cannot extend an already expired session", () => {
  const f = fixture();
  f.advance(101);
  f.monitor.activity();
  f.monitor.check();
  f.runTimer();
  assert.equal(f.timeouts, 1);
  assert.equal(f.pending, null);
});

test("resuming a suspended tab checks elapsed wall time and disposal cancels timers", () => {
  const f = fixture();
  f.advance(120);
  f.monitor.check();
  assert.equal(f.timeouts, 1);
  const disposed = fixture();
  disposed.monitor.dispose();
  disposed.advance(120);
  disposed.monitor.check();
  disposed.monitor.activity();
  disposed.runTimer();
  assert.equal(disposed.timeouts, 0);
  assert.equal(disposed.pending, null);
});
