import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readRoute = (path) => readFileSync(path, "utf8");

test("workspace audit log reads require owner/admin role and AAL2", () => {
  const route = readRoute("src/app/api/audit-logs/route.ts");
  assert.match(route, /getRouteUser,\s*loadWorkspaceForUser,\s*requireAal2/);
  assert.match(route, /role\.role !== "owner" && role\.role !== "admin"/);
  assert.match(route, /const authz = await requireAal2\(request, supabase\)/);
  assert.ok(route.indexOf("const authz = await requireAal2") < route.indexOf('.from("audit_logs")'));
});

test("billing reads require owner role and AAL2", () => {
  const route = readRoute("src/app/api/billing/route.ts");
  assert.match(route, /getRouteUser,[\s\S]*?requireAal2/);
  assert.match(route, /workspaceRole\.role !== "owner"/);
  assert.match(route, /const authz = await requireAal2\(request, supabase\)/);
  assert.ok(route.indexOf("const authz = await requireAal2") < route.indexOf('.from("subscriptions")'));
});
