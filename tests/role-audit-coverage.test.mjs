import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("workspace creation and membership role changes append an audit event after the database mutation", async () => {
  const [create, onboarding, roleChange, removal, inviteAcceptance] = await Promise.all([
    read("../src/app/api/workspaces/create/route.ts"),
    read("../src/app/api/onboarding/route.ts"),
    read("../src/app/api/workspaces/update-role/route.ts"),
    read("../src/app/api/workspaces/remove-member/route.ts"),
    read("../src/app/api/workspaces/invite/accept/route.ts"),
  ]);

  const assertAfter = (source, mutation, event) => {
    const mutationIndex = source.indexOf(mutation);
    const eventIndex = source.indexOf(event, mutationIndex);
    assert.notEqual(mutationIndex, -1, `missing mutation marker: ${mutation}`);
    assert.ok(eventIndex > mutationIndex, `expected ${event} after ${mutation}`);
  };

  assertAfter(create, 'supabase.rpc(\n        "create_workspace_with_limit"', 'eventType: "workspace.created"');
  assertAfter(onboarding, 'supabase.rpc(\n            "create_workspace_with_limit"', 'eventType: "workspace.created"');
  assertAfter(roleChange, '.update({', 'eventType: "member.role_changed"');
  assertAfter(removal, '.delete()', 'eventType: "member.removed"');
  assertAfter(inviteAcceptance, '.rpc(', 'eventType: "invite.accepted"');
  assert.match(roleChange, /payload:\s*\{\s*target_user_id:\s*userId,\s*from_role:\s*targetMember\.role,\s*to_role:\s*role/);
});

test("workspace owner assignment has an audit label and a minimal role payload", async () => {
  const [helper, presentation, create, onboarding] = await Promise.all([
    read("../src/lib/auditLog.ts"),
    read("../src/lib/auditLogPresentation.ts"),
    read("../src/app/api/workspaces/create/route.ts"),
    read("../src/app/api/onboarding/route.ts"),
  ]);

  assert.match(helper, /"workspace\.created"/);
  assert.match(presentation, /"workspace\.created":\s*"Workspace created"/);
  for (const source of [create, onboarding]) {
    assert.match(source, /eventType:\s*"workspace\.created",\s*payload:\s*\{\s*role:\s*"owner"\s*\}/);
  }
});
