import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const migrationUrl = new URL(
  "../supabase/migrations/20261202100000_require_active_session_for_privileged_access.sql",
  import.meta.url,
);
const routeUrl = new URL("../src/lib/supabase/route.ts", import.meta.url);
const recoveryUrl = new URL("../src/app/api/security/mfa/recover/route.ts", import.meta.url);
const securityStatusUrl = new URL("../src/app/api/me/security-status/route.ts", import.meta.url);
const salesManagerMigrationUrl = new URL(
  "../supabase/migrations/20261206100000_require_aal2_for_sales_managers.sql",
  import.meta.url,
);
const platformAdminOverviewUrl = new URL("../src/app/api/admin/overview/route.ts", import.meta.url);
const platformAdminUsersUrl = new URL("../src/app/api/admin/users/route.ts", import.meta.url);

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

test("sales managers require MFA in status, API authorization, and workspace RLS", async () => {
  const [route, securityStatus, migration] = await Promise.all([
    readFile(routeUrl, "utf8"),
    readFile(securityStatusUrl, "utf8"),
    readFile(salesManagerMigrationUrl, "utf8"),
  ]);

  assert.match(route, /privilegedRoles: string\[\] = \[[\s\S]*?"owner"[\s\S]*?"admin"[\s\S]*?"sales_manager"/);
  assert.match(securityStatus, /\["owner", "admin", "sales_manager"\]/);
  assert.equal(
    (migration.match(/not in \('owner', 'admin', 'sales_manager'\)/g) || []).length,
    2,
    "workspace membership and write helpers must gate sales managers",
  );
  assert.match(migration, /lower\(wm\.role\) in \('owner', 'admin', 'sales_manager'\)[\s\S]*?public\.has_active_aal2_session\(\)/);
});

test("platform-admin data routes require the trusted allowlist and active AAL2", async () => {
  const [overview, users] = await Promise.all([
    readFile(platformAdminOverviewUrl, "utf8"),
    readFile(platformAdminUsersUrl, "utf8"),
  ]);

  for (const route of [overview, users]) {
    assert.match(route, /isPlatformAdminUser\(user\)/);
    assert.match(route, /requireAal2\(request, supabase\)/);
  }
});
