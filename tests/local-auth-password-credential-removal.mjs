// Proves whether the documented Supabase Admin API can remove a password
// credential without deleting the user. Uses one synthetic local-only account.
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
const email = `auth-credential-removal-${randomUUID()}@example.invalid`;
const password = `Cf-${randomBytes(32).toString("base64url")}!`;
let userId;

try {
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error || !created.data.user) {
    throw new Error("Could not create synthetic local Auth user.");
  }
  userId = created.data.user.id;

  // `password: null` is not a documented password-removal operation. Check
  // both the API response and whether the existing secret remains usable.
  const update = await admin.auth.admin.updateUserById(userId, {
    password: null,
  });
  const emptyUpdate = await admin.auth.admin.updateUserById(userId, {
    password: "",
  });
  const login = await publicClient.auth.signInWithPassword({ email, password });
  const passwordStillAccepted = !login.error && Boolean(login.data.session);
  if (login.data.session) await publicClient.auth.signOut({ scope: "local" });

  if (passwordStillAccepted && emptyUpdate.error) {
    console.log(
      `CONFIRMED: password:null was ${update.error ? "rejected" : "accepted without changing the credential"}; an empty password was rejected; the synthetic user's original password still authenticates.`
    );
  } else {
    console.log(
      `RESULT NEEDS FOLLOW-UP: null update ${update.error ? "rejected" : "accepted"}, empty update ${emptyUpdate.error ? "rejected" : "accepted"}, original password ${passwordStillAccepted ? "still authenticates" : "does not authenticate"}; this alone does not prove the stored hash was removed.`
    );
  }
} finally {
  if (userId) {
    const cleanup = await admin.auth.admin.deleteUser(userId);
    if (cleanup.error) throw new Error("Could not delete the synthetic local Auth user.");
  }
}
