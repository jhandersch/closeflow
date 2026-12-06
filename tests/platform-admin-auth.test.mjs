import assert from "node:assert/strict";
import test from "node:test";
import { isPlatformAdminUser } from "../src/lib/platformAdmin.ts";

test("platform-admin recognition requires a confirmed allowlisted email", () => {
  const original = process.env.CLOSEFLOW_ADMIN_EMAILS;
  process.env.CLOSEFLOW_ADMIN_EMAILS = "root@example.invalid, security@example.invalid";

  try {
    assert.equal(
      isPlatformAdminUser({ email: "ROOT@example.invalid", email_confirmed_at: "2026-01-01T00:00:00Z" }),
      true,
    );
    assert.equal(
      isPlatformAdminUser({ email: "root@example.invalid", email_confirmed_at: null }),
      false,
      "an unconfirmed address must not be trusted",
    );
    assert.equal(
      isPlatformAdminUser({ email: "other@example.invalid", email_confirmed_at: "2026-01-01T00:00:00Z" }),
      false,
    );
    assert.equal(isPlatformAdminUser(null), false);
  } finally {
    if (original === undefined) delete process.env.CLOSEFLOW_ADMIN_EMAILS;
    else process.env.CLOSEFLOW_ADMIN_EMAILS = original;
  }
});
