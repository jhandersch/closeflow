import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const migrationUrl = new URL(
  "../supabase/migrations/20261202100000_require_active_session_for_privileged_access.sql",
  import.meta.url,
);
const routeUrl = new URL("../src/lib/supabase/route.ts", import.meta.url);
const recoveryUrl = new URL("../src/app/api/security/mfa/recover/route.ts", import.meta.url);

test("privileged AAL2 requires the matching live Supabase auth session", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /function public\.has_active_auth_session\(\)/);
  assert.match(migration, /auth\.jwt\(\)\s*->>\s*'session_id'/);
  assert.match(migration, /from auth\.sessions as s[\s\S]*?s\.user_id = auth\.uid\(\)/);
  assert.match(migration, /s\.not_after is null or s\.not_after > pg_catalog\.now\(\)/);
  assert.match(migration, /function public\.has_active_aal2_session\(\)/);
  assert.match(migration, /coalesce\(auth\.jwt\(\)\s*->>\s*'aal', ''\) = 'aal2'[\s\S]*?public\.has_active_auth_session\(\)/);
  assert.match(migration, /public\.has_active_aal2_session\(\)/);
});

test("HTTP AAL2 check fails closed when active-session validation errors", async () => {
  const route = await readFile(routeUrl, "utf8");
  assert.match(route, /supabase\.rpc\("has_active_aal2_session"\)/);
  assert.match(route, /!error && activeSession === true[\s\S]*?:\s*"aal1"/);
});

test("MFA recovery globally revokes sessions after resetting factors", async () => {
  const recovery = await readFile(recoveryUrl, "utf8");
  assert.match(recovery, /admin\.auth\.admin\.signOut\(accessToken, "global"\)/);
  assert.match(recovery, /stage: "session_revoke"/);
  assert.ok(
    recovery.indexOf('admin.auth.admin.signOut(accessToken, "global")') <
      recovery.indexOf('await recordRecoveryEvent(user.id, "mfa.recovery.completed"'),
    "recovery completion must be recorded only after the session revocation attempt",
  );
});
