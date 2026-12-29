import assert from "node:assert/strict";
import test from "node:test";
import { resolvePlatformRole } from "../src/lib/platformAdmin.ts";

const config = { adminEmails: " Admin@example.invalid " };
const identity = (email, confirmed = true) => ({
  email,
  email_confirmed_at: confirmed ? "2026-12-15T00:00:00Z" : null,
});

test("only a confirmed, explicitly listed identity receives platform admin", () => {
  assert.equal(resolvePlatformRole(identity(" ADMIN@example.invalid "), config), "admin");
  assert.equal(resolvePlatformRole(identity("support@example.invalid"), config), null);
  assert.equal(resolvePlatformRole(identity("member@example.invalid"), config), null);
  assert.equal(resolvePlatformRole(identity("admin@example.invalid", false), config), null);
  assert.equal(resolvePlatformRole(null, config), null);
  assert.equal(resolvePlatformRole(identity("admin@example.invalid"), {}), null);
});
