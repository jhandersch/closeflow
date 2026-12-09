import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Google OAuth callback bounds untrusted code and state before exchanging the code", async () => {
  const source = await readFile(new URL("../src/app/api/integrations/google/callback/route.ts", import.meta.url), "utf8");
  assert.match(source, /MAX_OAUTH_CODE_LENGTH\s*=\s*2_048/);
  assert.match(source, /MAX_OAUTH_STATE_LENGTH\s*=\s*512/);
  assert.match(source, /code\.length\s*>\s*MAX_OAUTH_CODE_LENGTH/);
  assert.match(source, /state\.length\s*>\s*MAX_OAUTH_STATE_LENGTH/);
  assert.ok(
    source.indexOf("state.length > MAX_OAUTH_STATE_LENGTH") < source.indexOf("exchangeGoogleCode(config, code)"),
    "unbounded OAuth parameters must be rejected before the token exchange",
  );
});
