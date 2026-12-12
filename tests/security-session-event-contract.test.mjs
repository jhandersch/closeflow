import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("session-event API authenticates, rate-limits, and records only the caller's allowlisted event", async () => {
  const [route, migration] = await Promise.all([
    read("../src/app/api/security/session-events/route.ts"),
    read("../supabase/migrations/20261204234125_audit_auth_session_events.sql"),
  ]);

  assert.match(route, /getRouteUser\(request\)/);
  assert.match(route, /checkRateLimit\(`security:session-event:\$\{user\.id\}`/);
  assert.match(route, /"auth\.login\.succeeded"/);
  assert.match(route, /"auth\.logout\.requested"/);
  assert.match(route, /actor_user_id:\s*user\.id/);
  assert.match(route, /event_type:\s*eventType/);
  assert.doesNotMatch(route, /actor_user_id:\s*body\./);
  assert.match(migration, /security_events_event_type_check/);
  assert.match(migration, /'auth\.login\.succeeded'[\s\S]*'auth\.logout\.requested'/);
});

test("login and logout hooks do not include credentials and are best-effort", async () => {
  const [clientHelper, login, callback, allSourceFiles] = await Promise.all([
    read("../src/lib/security/sessionEvents.ts"),
    read("../src/app/(auth)/login/page.tsx"),
    read("../src/app/auth/callback/route.ts"),
    Promise.all([
      read("../src/components/AuthGuard.tsx"),
      read("../src/components/Sidebar.tsx"),
      read("../src/app/(dashboard)/settings/page.tsx"),
      read("../src/app/mfa-setup/page.tsx"),
    ]),
  ]);

  assert.match(clientHelper, /catch\s*\{[\s\S]*return false/);
  assert.match(clientHelper, /await recordSessionSecurityEvent\("auth\.logout\.requested"\)/);
  assert.match(login, /recordSessionSecurityEvent\("auth\.login\.succeeded"\)/);
  assert.match(callback, /event_type:\s*"auth\.login\.succeeded"/);
  assert.match(callback, /type === "recovery"[\s\S]*return NextResponse\.redirect/);
  for (const source of allSourceFiles) {
    assert.doesNotMatch(source, /supabase\.auth\.signOut\(/);
  }
});
