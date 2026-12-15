import assert from "node:assert/strict";
import test from "node:test";
import { getSuspendedAccountIds } from "../src/lib/accountAccess.ts";

test("background account lookup deduplicates IDs and checks only active suspensions", async () => {
  const calls = [];
  const client = { from(table) {
    calls.push(table);
    return { select(columns) {
      calls.push(columns);
      return { in(column, ids) {
        calls.push([column, ids]);
        return { async is(column, value) {
          calls.push([column, value]);
          return { data: [{ user_id: "b" }], error: null };
        } };
      } };
    } };
  } };
  assert.deepEqual([...await getSuspendedAccountIds(client, ["a", "b", "b", null])], ["b"]);
  assert.deepEqual(calls, ["account_access_suspensions", "user_id", ["user_id", ["a", "b"]], ["resumed_at", null]]);
  assert.deepEqual([...await getSuspendedAccountIds(null, [])], []);
});

test("background processing stops when suspension status cannot be checked", async () => {
  const query = { is: async () => ({ data: null, error: {} }) };
  const client = { from: () => ({ select: () => ({ in: () => query }) }) };
  await assert.rejects(getSuspendedAccountIds(client, ["a"]), /could not be verified/);
});
