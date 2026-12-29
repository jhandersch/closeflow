// Tests freeing a synthetic user's email for a later OAuth-created user.
// Restricted to local Supabase and never prints addresses, passwords, or keys.
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
for (const [name, value] of Object.entries({ url, anonKey, serviceRoleKey })) {
  if (!value) throw new Error(`Missing required local test setting: ${name}`);
}
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  throw new Error("This proof is restricted to localhost Supabase.");
}

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const publicClient = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const originalEmail = `auth-email-move-${randomUUID()}@example.invalid`;
const migrationEmail = `auth-email-migration-${randomUUID()}@example.invalid`;
const password = `Cf-${randomBytes(32).toString("base64url")}!`;
let userId;

try {
  const created = await admin.auth.admin.createUser({
    email: originalEmail,
    password,
    email_confirm: true,
  });
  if (created.error || !created.data.user) {
    throw new Error("Could not create synthetic local Auth user.");
  }
  userId = created.data.user.id;

  const moved = await admin.auth.admin.updateUserById(userId, {
    email: migrationEmail,
    email_confirm: true,
  });
  if (moved.error || moved.data.user?.email !== migrationEmail) {
    throw new Error("Could not move synthetic user to its temporary email.");
  }

  const originalLogin = await publicClient.auth.signInWithPassword({
    email: originalEmail,
    password,
  });
  if (!originalLogin.error) {
    await publicClient.auth.signOut({ scope: "local" });
    throw new Error("The original email still authenticates after the email move.");
  }

  const migrationLogin = await publicClient.auth.signInWithPassword({
    email: migrationEmail,
    password,
  });
  if (migrationLogin.error || !migrationLogin.data.session) {
    throw new Error("The old account could not sign in through its temporary email.");
  }
  await publicClient.auth.signOut({ scope: "local" });

  console.log(
    "PASS: the synthetic account kept its password at a temporary address and the original email no longer authenticated."
  );
} finally {
  if (userId) {
    const cleanup = await admin.auth.admin.deleteUser(userId);
    if (cleanup.error) throw new Error("Could not delete the synthetic local Auth user.");
  }
}
