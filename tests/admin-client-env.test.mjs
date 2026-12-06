import assert from "node:assert/strict";
import test from "node:test";

test("admin client module imports without privileged environment variables and fails closed on use", async () => {
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    const { createAdminClient } = await import("../src/lib/supabase/admin.ts");
    assert.throws(
      () => createAdminClient(),
      /Missing NEXT_PUBLIC_SUPABASE_URL/,
      "an admin client must not be constructed without its server URL",
    );

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://preview-disabled.invalid";
    assert.throws(
      () => createAdminClient(),
      /Missing SUPABASE_SERVICE_ROLE_KEY/,
      "an admin client must not be constructed without the service role key",
    );
  } finally {
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousServiceRoleKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousServiceRoleKey;
  }
});

test("email module imports without Resend credentials and fails closed on send", async () => {
  const previousApiKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;

  try {
    const { sendOperatorAlertEmail } = await import("../src/lib/email.ts");
    await assert.rejects(
      sendOperatorAlertEmail({ to: "security@example.invalid", subject: "test", lines: ["test"] }),
      /RESEND_API_KEY is missing/,
    );
  } finally {
    if (previousApiKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousApiKey;
  }
});
