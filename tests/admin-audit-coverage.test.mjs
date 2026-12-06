import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("platform-admin read endpoints require AAL2 and withhold data if audit persistence fails", async () => {
  const [users, overview, helper, migration] = await Promise.all([
    read("../src/app/api/admin/users/route.ts"),
    read("../src/app/api/admin/overview/route.ts"),
    read("../src/lib/security/adminEvents.ts"),
    read("../supabase/migrations/20261205000905_audit_platform_admin_reads.sql"),
  ]);

  for (const [source, eventType] of [
    [users, "admin.users.viewed"],
    [overview, "admin.overview.viewed"],
  ]) {
    assert.match(source, /isPlatformAdminUser\(user\)/);
    assert.match(source, /requireAal2\(request, supabase\)/);
    const recordIndex = source.indexOf(`recordAdminReadEvent(user.id, "${eventType}")`);
    assert.notEqual(recordIndex, -1);
    const failureGate = source.indexOf("if (!eventRecorded)", recordIndex);
    const responseIndex = source.indexOf("return NextResponse.json({", recordIndex);
    assert.ok(failureGate > recordIndex);
    assert.ok(responseIndex > failureGate);
    assert.match(source.slice(failureGate, responseIndex), /status:\s*503/);
  }

  assert.match(helper, /actor_user_id:\s*actorUserId/);
  assert.match(helper, /event_type:\s*eventType/);
  assert.match(helper, /details:\s*\{\}/);
  assert.doesNotMatch(helper, /email|remote_addr|user_agent|access_token/i);
  assert.match(migration, /'admin\.users\.viewed'[\s\S]*'admin\.overview\.viewed'/);
});
