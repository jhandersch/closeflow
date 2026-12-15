import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { listenForSessionActivity } from "../src/lib/sessionActivityEvents.ts";

test("authenticated dashboard sessions have an inactivity timeout", async () => {
  const source = await readFile(
    new URL("../src/components/AuthGuard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /SESSION_IDLE_TIMEOUT_MS = 30 \* 60 \* 1000/);
  assert.match(source, /supabase\.auth\.signOut\(\{ scope: "local" \}\)/);
  assert.match(source, /listenForSessionActivity\(window, onActivity\)/);
});

test("clicks, movement, typing, touch and scrolling report activity until unsubscribed", () => {
  const target = new EventTarget();
  let count = 0;
  const stop = listenForSessionActivity(target, () => { count++; });
  const events = ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"];
  for (const event of events) target.dispatchEvent(new Event(event));
  assert.equal(count, events.length);
  target.dispatchEvent(new Event("visibilitychange"));
  assert.equal(count, events.length);
  stop();
  for (const event of events) target.dispatchEvent(new Event(event));
  assert.equal(count, events.length);
});
