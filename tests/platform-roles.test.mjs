import assert from "node:assert/strict";
import test from "node:test";
import {
  isPlatformAdminUser,
  isPlatformSupportUser,
  resolvePlatformRole,
} from "../src/lib/platformAdmin.ts";

const config = {
  adminEmails: " Admin@example.invalid, overlap@example.invalid ",
  supportEmails: "support@example.invalid, OVERLAP@example.invalid",
};
const identity = (email, confirmed = true) => ({
  email,
  email_confirmed_at: confirmed ? "2026-12-15T00:00:00Z" : null,
});

test("platform roles are distinct and normalized", () => {
  assert.equal(resolvePlatformRole(identity(" ADMIN@example.invalid "), config), "admin");
  assert.equal(resolvePlatformRole(identity("support@example.invalid"), config), "support");
  assert.equal(resolvePlatformRole(identity("member@example.invalid"), config), null);
});

test("unconfirmed, missing and conflicting identities grant no role", () => {
  assert.equal(resolvePlatformRole(identity("admin@example.invalid", false), config), null);
  assert.equal(resolvePlatformRole(null, config), null);
  assert.equal(resolvePlatformRole(identity(""), config), null);
  assert.equal(resolvePlatformRole(identity("overlap@example.invalid"), config), null);
  assert.equal(resolvePlatformRole(identity("admin@example.invalid"), {}), null);
});

test("the production admin predicate never grants support identities admin access", () => {
  const previousAdmin = process.env.CLOSEFLOW_ADMIN_EMAILS;
  const previousSupport = process.env.CLOSEFLOW_SUPPORT_EMAILS;
  try {
    process.env.CLOSEFLOW_ADMIN_EMAILS = config.adminEmails;
    process.env.CLOSEFLOW_SUPPORT_EMAILS = config.supportEmails;
    assert.equal(isPlatformAdminUser(identity("admin@example.invalid")), true);
    assert.equal(isPlatformAdminUser(identity("support@example.invalid")), false);
    assert.equal(isPlatformSupportUser(identity("support@example.invalid")), true);
    assert.equal(isPlatformAdminUser(identity("overlap@example.invalid")), false);
    assert.equal(isPlatformSupportUser(identity("overlap@example.invalid")), false);
  } finally {
    if (previousAdmin === undefined) delete process.env.CLOSEFLOW_ADMIN_EMAILS;
    else process.env.CLOSEFLOW_ADMIN_EMAILS = previousAdmin;
    if (previousSupport === undefined) delete process.env.CLOSEFLOW_SUPPORT_EMAILS;
    else process.env.CLOSEFLOW_SUPPORT_EMAILS = previousSupport;
  }
});
