import assert from "node:assert/strict";
import test from "node:test";
import { prepareAccountAuthRestore, suspendAccountAuth } from "../src/lib/accountAuthSuspension.ts";

const future = "2099-01-01T00:00:00.000Z";
const other = "2098-01-01T00:00:00.000Z";
function fixture(initialBan = null) {
  const f = { state: "pending", until: null, ban: initialBan, writes: [], failUpdate: false };
  f.admin = {
    rpc: (name, args) => {
      if (name === "get_account_access_status") return { maybeSingle: async () => ({
        data: { auth_ban_state: f.state, auth_banned_until: f.until, resumed_at: null }, error: null,
      }) };
      return (async () => {
      if (f.state !== args.p_expected) return { data: false, error: null };
      f.state = args.p_state;
      f.until = args.p_until;
      return { data: true, error: null };
      })();
    },
    auth: { admin: {
      getUserById: async () => ({ data: { user: { banned_until: f.ban } }, error: null }),
      updateUserById: async (_id, attributes) => {
        f.writes.push(attributes.ban_duration);
        if (f.failUpdate) return { data: { user: null }, error: new Error("offline") };
        f.ban = attributes.ban_duration === "none" ? null : future;
        return { data: { user: { banned_until: f.ban } }, error: null };
      },
    } },
  };
  return f;
}

test("managed Auth suspension is restored only after the recorded ban matches", async () => {
  const f = fixture();
  assert.equal(await suspendAccountAuth(f.admin, "target", "actor", "offboarding"), "complete");
  assert.equal(f.state, "managed");
  assert.equal(await prepareAccountAuthRestore(f.admin, "target", "actor"), true);
  assert.equal(f.state, "cleared");
  assert.deepEqual(f.writes, ["876000h", "none"]);
  f.ban = other;
  assert.equal(await prepareAccountAuthRestore(f.admin, "target", "actor"), false);
});

test("existing and changed external bans are preserved", async () => {
  const existing = fixture(other);
  assert.equal(await suspendAccountAuth(existing.admin, "target", "actor", "security"), "complete");
  assert.equal(existing.state, "external");
  assert.equal(await prepareAccountAuthRestore(existing.admin, "target", "actor"), false);
  assert.deepEqual(existing.writes, []);
  const changed = fixture();
  await suspendAccountAuth(changed.admin, "target", "actor", "security");
  changed.ban = other;
  assert.equal(await prepareAccountAuthRestore(changed.admin, "target", "actor"), false);
  assert.equal(changed.state, "external");
  assert.deepEqual(changed.writes, ["876000h"]);
  changed.ban = null;
  assert.equal(await prepareAccountAuthRestore(changed.admin, "target", "actor"), true);
});

test("ambiguous provider failures keep access suspended for review", async () => {
  const f = fixture();
  f.failUpdate = true;
  assert.equal(await suspendAccountAuth(f.admin, "target", "actor", "offboarding"), "pending");
  assert.equal(f.state, "applying");
  assert.equal(await prepareAccountAuthRestore(f.admin, "target", "actor"), false);
  assert.equal(await suspendAccountAuth(f.admin, "target", "actor", "offboarding"), "pending");
  assert.equal(f.writes.length, 1);
});
