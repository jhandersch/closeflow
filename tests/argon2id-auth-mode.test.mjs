import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  canUseManagedPasswordAuth,
  getEnabledOAuthProviders,
  isArgon2idAuthEnabled,
} from "../src/lib/security/authMode.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

test("Argon2id auth mode is opt-in and permits only the Keycloak OIDC provider", () => {
  assert.equal(isArgon2idAuthEnabled(undefined), false);
  assert.equal(isArgon2idAuthEnabled("false"), false);
  assert.equal(isArgon2idAuthEnabled("true"), true);
  assert.deepEqual(getEnabledOAuthProviders(false), ["google", "azure"]);
  assert.deepEqual(getEnabledOAuthProviders(true), ["keycloak"]);
  assert.equal(canUseManagedPasswordAuth(false), true);
  assert.equal(canUseManagedPasswordAuth(true), false);
});

test("login and settings UI use the provider-only guard, PKCE-compatible OAuth scopes, and hide managed password paths", () => {
  const login = read("src/app/(auth)/login/page.tsx");
  const settings = read("src/app/(dashboard)/settings/page.tsx");
  const callback = read("src/app/auth/callback/route.ts");

  assert.match(login, /isArgon2idAuthEnabled/);
  assert.match(login, /getEnabledOAuthProviders/);
  assert.match(login, /scopes:\s*["']openid email profile["']/);
  assert.match(login, /canUseManagedPasswordAuth/);
  assert.match(settings, /canUseManagedPasswordAuth/);
  assert.match(callback, /identity\.provider === "keycloak"/);
  assert.match(callback, /aalData\.nextLevel === "aal2"/);
});
