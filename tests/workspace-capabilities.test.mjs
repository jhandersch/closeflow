import assert from "node:assert/strict";
import test from "node:test";
import { WORKSPACE_ROLES, hasWorkspaceCapability } from "../src/lib/workspaceCapabilities.ts";

test("workspace capability matrix has explicit upper bounds", () => {
  const expected = {
    owner: [true, true, true, true],
    admin: [true, true, true, false],
    sales_manager: [true, true, false, false],
    sales_rep: [true, true, false, false],
    member: [true, true, false, false],
    viewer: [true, false, false, false],
  };
  for (const role of WORKSPACE_ROLES) {
    assert.deepEqual(["read", "write", "administer", "own"].map(
      capability => hasWorkspaceCapability(role, capability),
    ), expected[role], role);
  }
});

test("support and unknown identities receive no workspace capability", () => {
  for (const role of ["support", "platform_admin", "", null, "__proto__"]) {
    for (const capability of ["read", "write", "administer", "own"]) {
      assert.equal(hasWorkspaceCapability(role, capability), false);
    }
  }
});
