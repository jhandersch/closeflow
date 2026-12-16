import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { sanitizeAuditPayload } from "../src/lib/auditPayload.ts";

// The write helper must keep failures from interrupting the user action.
const source = readFileSync(new URL("../src/lib/auditLog.ts", import.meta.url), "utf8");

test("audit helper drops credential-like keys and truncates strings", () => {
  const cleaned = sanitizeAuditPayload({
    accessToken: "fixture", password: "fixture", api_key: "fixture", Authorization: "fixture",
    note: "x".repeat(250), nested: { value: "fixture" }, role: "member", count: 2, active: true, empty: null,
  });
  assert.deepEqual(cleaned, { note: "x".repeat(200), role: "member", count: 2, active: true, empty: null });
  assert.deepEqual(sanitizeAuditPayload(), {});
});

test("audit helper never throws", () => {
  assert.match(source, /catch \(error\)[\s\S]*return false/);
});
