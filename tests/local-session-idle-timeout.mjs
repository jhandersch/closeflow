// Local-only functional test using a disposable account and ordinary sign-in.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

if (process.env.CLOSEFLOW_LOCAL_IDLE_TEST !== "1") throw new Error("Local test opt-in required.");
process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname) || !publicKey || !serviceKey) {
  throw new Error("Local Supabase configuration required.");
}
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, options);
const client = createClient(url, publicKey, options);
const db = new pg.Client({ host: "127.0.0.1", port: 54322, user: "postgres", password: "postgres", database: "postgres" });
const marker = `closeflow-idle-${randomUUID()}`;
const email = `${marker}@example.invalid`;
const password = `Cf_${randomUUID()}_R8!`;
let userId;
await db.connect();
try {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true,
    user_metadata: { closeflow_test_marker: marker } });
  assert.ifError(created.error);
  userId = created.data.user.id;
  const login = await client.auth.signInWithPassword({ email, password });
  assert.ifError(login.error);
  const touch = await client.rpc("touch_active_auth_session");
  assert.ifError(touch.error);
  assert.equal(touch.data, true);
  const active = await client.from("workspaces").select("id").limit(1);
  assert.ifError(active.error);

  const changed = await db.query(`update public.auth_session_activity a set last_seen_at = now() - interval '31 minutes'
    from auth.sessions s where a.session_id = s.id and s.user_id = $1 returning a.session_id`, [userId]);
  assert.equal(changed.rowCount, 1, "exactly one synthetic session must be expired");
  const expired = await client.from("workspaces").select("id").limit(1);
  assert.equal(expired.error?.code, "PT403", "expired session must be denied protected data");
  const lateReport = await client.rpc("touch_active_auth_session");
  assert.ok(lateReport.error || lateReport.data === false, "expired session must not be extended");

  const freshLogin = await client.auth.signInWithPassword({ email, password });
  assert.ifError(freshLogin.error);
  const fresh = await client.rpc("touch_active_auth_session");
  assert.ifError(fresh.error);
  assert.equal(fresh.data, true);
  const freshData = await client.from("workspaces").select("id").limit(1);
  assert.ifError(freshData.error);
  console.log("PASS local activity, expiration, protected data denial and fresh sign-in");
} finally {
  try {
    if (userId) {
      const fixture = await admin.auth.admin.getUserById(userId);
      assert.ifError(fixture.error);
      assert.equal(fixture.data.user?.user_metadata?.closeflow_test_marker, marker);
      assert.ifError((await admin.auth.admin.deleteUser(userId)).error);
    }
  } finally { await db.end(); }
}
