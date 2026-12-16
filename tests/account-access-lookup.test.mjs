import assert from "node:assert/strict";
import test from "node:test";
import { getSuspendedAccountIds } from "../src/lib/accountAccess.ts";

test("background account lookup deduplicates IDs and checks only active suspensions", async () => {
  const calls = [];
  const client = { async rpc(name, args) {
    calls.push([name, args]);
    return { data: [{ user_id: "b", resumed_at: null }, { user_id: "a", resumed_at: "2026-01-01" }], error: null };
  } };
  assert.deepEqual([...await getSuspendedAccountIds(client, ["a", "b", "b", null])], ["b"]);
  assert.deepEqual(calls, [["get_account_access_status", { p_users: ["a", "b"] }]]);
  assert.deepEqual([...await getSuspendedAccountIds(null, [])], []);
});

test("background processing stops when suspension status cannot be checked", async () => {
  const client = { rpc: async () => ({ data: null, error: {} }) };
  await assert.rejects(getSuspendedAccountIds(client, ["a"]), /could not be verified/);
});
