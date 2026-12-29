// Checks whether the local Supabase Admin API can create a true passwordless
// account. Uses one synthetic account and prints only hash metadata, never a hash.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const databaseUrl = process.env.SUPABASE_DB_URL;
for (const [name, value] of Object.entries({ url, anonKey, serviceRoleKey, databaseUrl })) {
  if (!value) throw new Error(`Missing required local test setting: ${name}`);
}
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  throw new Error("This proof is restricted to localhost Supabase.");
}
if (!/^postgres(?:ql)?:\/\/(?:[^@/]+@)?(127\.0\.0\.1|localhost)(:\d+)?\//.test(databaseUrl)) {
  throw new Error("This proof is restricted to localhost Postgres.");
}

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const database = new Client({ connectionString: databaseUrl });
const email = `auth-passwordless-create-${randomUUID()}@example.invalid`;
let userId;

try {
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error || !created.data.user) {
    throw new Error("Could not create synthetic local Auth user without a supplied password.");
  }
  userId = created.data.user.id;

  await database.connect();
  const { rows } = await database.query(
    `SELECT encrypted_password IS NULL AS hash_null,
            encrypted_password = '' AS hash_empty,
            length(encrypted_password) AS hash_length,
            encrypted_password ~ '^\\$2[aby]\\$' AS bcrypt_format
       FROM auth.users WHERE id = $1::uuid`,
    [userId]
  );
  const meta = rows[0];
  if (!meta) throw new Error("Synthetic user was not present in the local Auth database.");

  if (meta.hash_null || meta.hash_empty) {
    console.log("PASS: Admin createUser without a password stored no password hash.");
  } else {
    assert.equal(meta.bcrypt_format, true);
    assert.equal(meta.hash_length, 60);
    console.log(
      "CONFIRMED LIMITATION: Admin createUser without a supplied password still stores a bcrypt-format credential (length 60); no hash value was printed."
    );
  }
} finally {
  if (userId) {
    const cleanup = await admin.auth.admin.deleteUser(userId);
    if (cleanup.error) throw new Error("Could not delete the synthetic local Auth user.");
  }
  await database.end();
}
