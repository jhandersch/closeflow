import assert from "node:assert/strict";
import test from "node:test";
import { changePasswordAndRevokeSessions } from "../src/lib/passwordChange.ts";

test("password update is followed by global sign-out", async () => {
  const calls = [];
  const auth = {
    updateUser: async (attributes) => { calls.push(["update", attributes]); return { error: null }; },
    signOut: async (options) => { calls.push(["signOut", options]); return { error: null }; },
  };
  assert.deepEqual(await changePasswordAndRevokeSessions(auth, "local-fixture"), { status: "complete" });
  assert.deepEqual(calls, [["update", { password: "local-fixture" }], ["signOut", { scope: "global" }]]);
});

test("failed password updates do not claim or attempt revocation", async () => {
  const error = new Error("local fixture failure");
  for (const updateUser of [async () => ({ error }), async () => { throw error; }]) {
    let signedOut = false;
    const result = await changePasswordAndRevokeSessions({
      updateUser, signOut: async () => { signedOut = true; return { error: null }; },
    }, "local-fixture");
    assert.equal(result.status, "update-failed");
    assert.equal(result.error, error);
    assert.equal(signedOut, false);
  }
});

test("failed global sign-out is reported separately after a successful update", async () => {
  for (const signOut of [async () => ({ error: new Error("fixture") }), async () => { throw new Error("fixture"); }]) {
    const result = await changePasswordAndRevokeSessions({ updateUser: async () => ({ error: null }), signOut }, "local-fixture");
    assert.deepEqual(result, { status: "revocation-failed" });
  }
});
