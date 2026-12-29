import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const loginPage = new URL("../src/app/(auth)/login/page.tsx", import.meta.url);
const settingsPage = new URL("../src/app/(dashboard)/settings/page.tsx", import.meta.url);

test("password recovery uses the shared password and session revocation flow", async () => {
  const source = await readFile(loginPage, "utf8");
  assert.match(source, /changePasswordAndRevokeSessions\(supabase\.auth, password\)/);
  assert.match(source, /result\.status === "revocation-failed"/);
});

test("settings uses the shared password and session revocation flow", async () => {
  const source = await readFile(settingsPage, "utf8");
  assert.match(source, /changePasswordAndRevokeSessions\(supabase\.auth, newPassword\)/);
  assert.match(source, /result\.status === "revocation-failed"/);
});
