import assert from "node:assert/strict";
import test from "node:test";
import { isValidIsoDateRange } from "../src/lib/requestValidation.ts";

test("ISO calendar ranges accept valid inclusive ranges up to the configured maximum", () => {
  assert.equal(isValidIsoDateRange("2024-02-28", "2024-02-29", 2), true);
  assert.equal(isValidIsoDateRange("2024-01-01", "2024-12-31", 366), true);
});

test("ISO calendar ranges reject invalid dates, reversed ranges, and excess spans", () => {
  assert.equal(isValidIsoDateRange("2025-02-29", "2025-03-01"), false);
  assert.equal(isValidIsoDateRange("2025-2-01", "2025-03-01"), false);
  assert.equal(isValidIsoDateRange("2025-03-02", "2025-03-01"), false);
  assert.equal(isValidIsoDateRange("2025-01-01", "2026-01-02", 366), false);
  assert.equal(isValidIsoDateRange("0000-01-01", "9999-12-31"), false);
});
