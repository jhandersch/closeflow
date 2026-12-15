// Verify the application password-change helper against local Supabase Auth.
// Inspect session rows for a disposable account without reusing revoked tokens.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { changePasswordAndRevokeSessions } from "../src/lib/passwordChange.ts";

if (process.env.CLOSEFLOW_LOCAL_PASSWORD_REVOCATION_TEST !== "1") {
  throw new Error("Local test opt-in required.");
}
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).flatMap(line => {
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
  return match ? [[match[1], match[2].replace(/^["']|["']$/g, "")]] : [];
}));
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
if (!url || !publicKey || !serviceKey || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
  || new URL(url).protocol !== "http:" || new URL(url).port !== "54321") {
  throw new Error("Local Supabase configuration on port 54321 required.");
}
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, options);
const client = () => createClient(url, publicKey, options);
const db = new pg.Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
const marker = `closeflow-password-revocation-${randomUUID()}`;
const email = `${marker}@example.invalid`;
const initial = `Cf_${randomUUID()}_R8!`;
const replacement = `Cf_${randomUUID()}_R9!`;
let userId;
const sessions = async () => (await db.query("select id from auth.sessions where user_id = $1", [userId])).rows;
const login = async (instance, password) => {
  const result = await instance.auth.signInWithPassword({ email, password });
  assert.ifError(result.error);
  assert.ok(result.data.session, "local sign-in must create a session");
};
await db.connect();
try {
  const created = await admin.auth.admin.createUser({ email, password: initial, email_confirm: true,
    user_metadata: { closeflow_test_marker: marker } });
  assert.ifError(created.error);
  userId = created.data.user.id;
  const first = client(), second = client();
  await login(first, initial);
  await login(second, initial);
  assert.equal((await sessions()).length, 2, "two independent local sessions must exist");
  const change = await changePasswordAndRevokeSessions(first.auth, replacement);
  assert.equal(change.status, "complete", "password change and global sign-out must succeed");
  assert.equal((await sessions()).length, 0, "all previous local sessions must be removed");
  const fresh = client();
  await login(fresh, replacement);
  const active = await fresh.rpc("has_active_auth_session");
  assert.ifError(active.error);
  assert.equal(active.data, true, "new session must be accepted");
  assert.equal((await sessions()).length, 1, "only the new local session must remain");
  console.log("PASS local password change, global session removal and fresh session");
} finally {
  try {
    if (userId) {
      const current = await admin.auth.admin.getUserById(userId);
      assert.ifError(current.error);
      assert.equal(current.data.user?.user_metadata?.closeflow_test_marker, marker);
      assert.ifError((await admin.auth.admin.deleteUser(userId)).error);
      const remaining = await admin.auth.admin.getUserById(userId);
      assert.ok(!remaining.data.user && (!remaining.error || remaining.error.status === 404), "cleanup must be verified");
    }
  } finally { await db.end(); }
}
