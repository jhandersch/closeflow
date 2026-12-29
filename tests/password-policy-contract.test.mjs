import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { exceedsManagedPasswordByteLimit } from "../src/lib/security/passwordPolicy.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

test("local Supabase password minimum matches both app password-change flows", () => {
  const config = read("supabase/config.toml");
  const recoveryFlow = read("src/app/(auth)/login/page.tsx");
  const settingsFlow = read("src/app/(dashboard)/settings/page.tsx");

  const configuredMinimum = config.match(/^minimum_password_length\s*=\s*(\d+)\s*$/m);
  assert.ok(configuredMinimum, "Supabase minimum_password_length must be explicitly configured");

  const minimum = Number(configuredMinimum[1]);
  assert.ok(minimum >= 8, "the configured minimum must be at least Supabase's recommended 8 characters");

  assert.match(
    recoveryFlow,
    new RegExp(`password\\.length\\s*<\\s*${minimum}\\b`),
    "the recovery password flow must enforce the configured minimum",
  );
  assert.match(
    settingsFlow,
    new RegExp(`newPassword\\.length\\s*<\\s*${minimum}\\b`),
    "the settings password-change flow must enforce the configured minimum",
  );
});
test("managed bcrypt byte limit is enforced in reset, signup, and settings flows", () => {
  const login = read("src/app/(auth)/login/page.tsx");
  const settings = read("src/app/(dashboard)/settings/page.tsx");

  assert.equal(exceedsManagedPasswordByteLimit("A".repeat(72)), false);
  assert.equal(exceedsManagedPasswordByteLimit("A".repeat(73)), true);
  assert.equal(exceedsManagedPasswordByteLimit("ä".repeat(36)), false);
  assert.equal(exceedsManagedPasswordByteLimit("ä".repeat(37)), true);
  assert.match(login, /if \(exceedsManagedPasswordByteLimit\(password\)\)/);
  assert.match(settings, /if \(exceedsManagedPasswordByteLimit\(newPassword\)\)/);
});
