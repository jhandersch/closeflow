// Verifies the local managed Auth bcrypt parameters without printing any hashes.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const databaseUrl = process.env.SUPABASE_DB_URL;
for (const [name, value] of Object.entries({ url, serviceRoleKey, databaseUrl })) {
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
const runId = randomUUID();
const sharedPassword = `Cf-${randomUUID()}!`;
const createdUserIds = new Set();
const attemptedEmails = new Set();
let databaseConnected = false;

async function createSyntheticUser(label, password) {
  const email = `bcrypt-policy-${label}-${runId}@example.invalid`;
  attemptedEmails.add(email);
  const result = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (result.data?.user?.id) createdUserIds.add(result.data.user.id);
  return { email, result };
}

async function readCredentialMetadata(userId) {
  const { rows } = await database.query(
    `SELECT encrypted_password ~ '^\\$2[aby]\\$' AS bcrypt_format,
            split_part(encrypted_password, '$', 3)::integer AS bcrypt_cost,
            length(encrypted_password) AS credential_length
       FROM auth.users WHERE id = $1::uuid`,
    [userId]
  );
  assert.equal(rows.length, 1);
  return rows[0];
}

try {
  await database.connect();
  databaseConnected = true;

  const first = await createSyntheticUser("salt-a", sharedPassword);
  assert.equal(first.result.error, null, "first synthetic bcrypt account should be created");
  const second = await createSyntheticUser("salt-b", sharedPassword);
  assert.equal(second.result.error, null, "second synthetic bcrypt account should be created");

  const firstMeta = await readCredentialMetadata(first.result.data.user.id);
  const secondMeta = await readCredentialMetadata(second.result.data.user.id);
  assert.equal(firstMeta.bcrypt_format, true);
  assert.equal(secondMeta.bcrypt_format, true);
  assert.ok(firstMeta.bcrypt_cost >= 10, "bcrypt work factor must meet OWASP's minimum");
  assert.equal(firstMeta.bcrypt_cost, secondMeta.bcrypt_cost);
  assert.equal(firstMeta.credential_length, 60);

  const differentSalts = await database.query(
    `SELECT a.encrypted_password <> b.encrypted_password AS distinct_hashes
       FROM auth.users AS a JOIN auth.users AS b ON a.id = $1::uuid AND b.id = $2::uuid`,
    [first.result.data.user.id, second.result.data.user.id]
  );
  assert.equal(differentSalts.rows[0].distinct_hashes, true, "identical passwords must have distinct salted hashes");

  const exactly72Bytes = `${"A".repeat(60)}Aa1!12345678`;
  assert.equal(Buffer.byteLength(exactly72Bytes, "utf8"), 72);
  const boundary = await createSyntheticUser("72-byte", exactly72Bytes);
  assert.equal(boundary.result.error, null, "72-byte bcrypt boundary should be accepted");
  const signIn = await admin.auth.signInWithPassword({ email: boundary.email, password: exactly72Bytes });
  assert.equal(signIn.error, null, "72-byte password should authenticate without truncation");

  const overLimitPassword = `${exactly72Bytes}X`;
  assert.equal(Buffer.byteLength(overLimitPassword, "utf8"), 73);
  const overLimit = await createSyntheticUser("73-byte", overLimitPassword);
  assert.ok(overLimit.result.error, "passwords over bcrypt's 72-byte limit must be rejected");
  const overLimitRows = await database.query(
    `SELECT count(*)::integer AS count FROM auth.users WHERE email = $1`,
    [overLimit.email]
  );
  assert.equal(overLimitRows.rows[0].count, 0, "over-limit password must not create an account");

  console.log(
    `PASS: local Supabase bcrypt cost ${firstMeta.bcrypt_cost} (>=10), salted hashes differ, 72-byte password works, and 73-byte password is rejected.`
  );
} finally {
  if (databaseConnected) {
    const cleanupRows = await database.query(
      "SELECT id FROM auth.users WHERE email = ANY($1::text[])",
      [[...attemptedEmails]]
    ).catch(() => ({ rows: [] }));
    for (const row of cleanupRows.rows) createdUserIds.add(row.id);
    await database.end().catch(() => {});
  }
  for (const id of createdUserIds) {
    await admin.auth.admin.deleteUser(id).catch(() => {});
  }
}
