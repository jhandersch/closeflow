import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const loginPage = new URL("../src/app/(auth)/login/page.tsx", import.meta.url);
const settingsPage = new URL("../src/app/(dashboard)/settings/page.tsx", import.meta.url);
const sessionEvents = new URL("../src/lib/security/sessionEvents.ts", import.meta.url);

test("password recovery globally signs out after password update", async () => {
  const source = await readFile(loginPage, "utf8");
  const updateMatch = source.match(/supabase\.auth\.updateUser\(\{\s*password,/);
  const updateIndex = updateMatch?.index ?? -1;
  assert.notEqual(updateIndex, -1);
  const signOutIndex = source.indexOf('signOutWithAudit({', updateIndex);
  const globalScopeIndex = source.indexOf('scope: "global"', signOutIndex);
  assert.notEqual(signOutIndex, -1);
  assert.ok(globalScopeIndex > signOutIndex);
});

test("settings password change globally signs out after password update", async () => {
  const source = await readFile(settingsPage, "utf8");
  const updateMatch = source.match(/supabase\.auth\.updateUser\(\{\s*password: newPassword,\s*current_password: currentPassword,/);
  const updateIndex = updateMatch?.index ?? -1;
  assert.notEqual(updateIndex, -1);
  const currentPasswordRequiredIndex = source.indexOf('if (!currentPassword)', source.lastIndexOf('const changePassword = async'));
  assert.ok(currentPasswordRequiredIndex > -1 && currentPasswordRequiredIndex < updateIndex);
  const signOutIndex = source.indexOf('signOutWithAudit({', updateIndex);
  const globalScopeIndex = source.indexOf('scope: "global"', signOutIndex);
  assert.notEqual(signOutIndex, -1);
  assert.ok(globalScopeIndex > signOutIndex);
});

test("email recovery updates the password without the previous password", async () => {
  const source = await readFile(loginPage, "utf8");
  const updateIndex = source.indexOf("supabase.auth.updateUser({");
  assert.notEqual(updateIndex, -1);
  const updateEnd = source.indexOf("});", updateIndex);
  const updateBody = source.slice(updateIndex, updateEnd);
  assert.match(updateBody, /password,/);
  assert.doesNotMatch(updateBody, /current_password/);
});

test("best-effort logout event is requested before provider sign-out", async () => {
  const source = await readFile(sessionEvents, "utf8");
  const auditIndex = source.indexOf('await recordSessionSecurityEvent("auth.logout.requested")');
  const signOutIndex = source.indexOf("supabase.auth.signOut(options)");
  assert.notEqual(auditIndex, -1);
  assert.ok(signOutIndex > auditIndex);
});
