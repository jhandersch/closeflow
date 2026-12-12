import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { parseLeadUpdatePayload } from "../src/lib/leadInput.ts";

const leadId = "123e4567-e89b-42d3-a456-426614174000";

test("accepts a valid lead update and defaults the entity type", () => {
  assert.deepEqual(parseLeadUpdatePayload({
    id: leadId,
    name: "  Ada Lovelace  ",
    status: "proposal",
    value: 2500,
    source: "recommendation",
    email: "ada@example.test",
    tags: ["  priority ", " ", "customer"],
    next_action_date: "2026-12-15",
  }), {
    ok: true,
    id: leadId,
    entityType: "lead",
    updates: {
      name: "Ada Lovelace",
      status: "proposal",
      value: 2500,
      source: "recommendation",
      email: "ada@example.test",
      tags: ["priority", "customer"],
      next_action_date: "2026-12-15",
    },
  });
});

test("accepts supported nullable customer fields and a boolean VIP flag", () => {
  const parsed = parseLeadUpdatePayload({
    id: leadId,
    entity_type: "customer",
    company: "Example GmbH",
    industry: null,
    is_vip: false,
    notes: null,
  });
  assert.deepEqual(parsed, {
    ok: true,
    id: leadId,
    entityType: "customer",
    updates: { company: "Example GmbH", industry: null, is_vip: false, notes: null },
  });
});

test("rejects malformed, empty, or unknown field sets", () => {
  for (const payload of [
    null,
    [],
    { id: leadId },
    { id: "not-a-uuid", name: "Ada" },
    { id: leadId, name: "Ada", workspace_id: leadId },
    { id: leadId, name: "Ada", deleted_at: null },
    { id: leadId, name: "Ada", last_activity_at: "2026-12-01T00:00:00Z" },
    { id: leadId, name: "Ada", stage_changed_at: "2026-12-01T00:00:00Z" },
    { id: leadId, entity_type: "workspace", name: "Ada" },
  ]) {
    assert.equal(parseLeadUpdatePayload(payload).ok, false, JSON.stringify(payload));
  }
});

test("rejects invalid field types and out-of-range values", () => {
  for (const payload of [
    { id: leadId, name: " " },
    { id: leadId, status: "admin" },
    { id: leadId, source: "unknown" },
    { id: leadId, value: -1 },
    { id: leadId, value: Number.NaN },
    { id: leadId, tags: ["valid", 42] },
    { id: leadId, is_vip: "true" },
    { id: leadId, email: "not-an-email" },
    { id: leadId, next_action_date: "2026-02-31" },
  ]) {
    assert.equal(parseLeadUpdatePayload(payload).ok, false, JSON.stringify(payload));
  }
});

test("the API route persists only validated update fields and derives timestamps server-side", async () => {
  const [route, hook] = await Promise.all([
    readFile(new URL("../src/app/api/leads/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/hooks/useLeadActions.ts", import.meta.url), "utf8"),
  ]);
  assert.match(route, /parseLeadUpdatePayload\(body\)/);
  assert.match(route, /\.update\(updatePayload\)/);
  assert.match(route, /last_activity_at:\s*new Date\(\)\.toISOString\(\)/);
  assert.match(route, /updatePayload\.stage_changed_at\s*=\s*new Date\(\)\.toISOString\(\)/);
  assert.doesNotMatch(route, /\.update\(updates\)/);
  assert.doesNotMatch(hook, /last_activity_at|stage_changed_at/);
});
