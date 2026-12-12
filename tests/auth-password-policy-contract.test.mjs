import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Supabase Auth rejects short passwords and expires email OTPs within ten minutes", async () => {
  const config = await read("../supabase/config.toml");
  assert.match(config, /^minimum_password_length\s*=\s*8\s*$/m);
  assert.match(config, /^password_requirements\s*=\s*""\s*$/m);
  assert.match(config, /^otp_expiry\s*=\s*600\s*$/m);
});

test("signup, reset, and password change preserve raw password values and require eight characters", async () => {
  const [login, settings] = await Promise.all([
    read("../src/app/(auth)/login/page.tsx"),
    read("../src/app/(dashboard)/settings/page.tsx"),
  ]);
  assert.match(login, /if \(password\.length < 8\)/);
  assert.match(login, /signUp\(\{\s*email: email\.trim\(\),\s*password,/s);
  assert.match(login, /updateUser\(\{\s*password,/s);
  assert.match(settings, /if \(newPassword\.length < 8\)/);
  assert.match(settings, /current_password: currentPassword,/);
  assert.doesNotMatch(login, /password\.trim\(\)|password\.toLowerCase\(\)|password\.slice\(/);
});
