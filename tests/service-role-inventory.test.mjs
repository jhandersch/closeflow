import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) files.push(...await sourceFiles(path));
    else if (/\.[cm]?[jt]sx?$/.test(entry.name)) files.push(path);
  }
  return files;
}

test("privileged client and service-key references match the reviewed inventory", async () => {
  const inventory = JSON.parse(await readFile("docs/security-service-role-inventory.json", "utf8"));
  const actual = [];
  for (const path of await sourceFiles("src")) {
    const source = await readFile(path, "utf8");
    if (/\bcreateAdminClient\b|process\.env\.SUPABASE_SERVICE_ROLE_KEY\b/.test(source)) actual.push(path);
    if (path !== "src/lib/supabase/admin.ts" && /process\.env\.SUPABASE_SERVICE_ROLE_KEY\b/.test(source)) {
      assert.doesNotMatch(source, /\bcreateClient\s*\(/, `${path} must use a scoped service client`);
    }
  }
  assert.deepEqual(actual.sort(), Object.keys(inventory).sort());
  assert.ok(Object.values(inventory).every(purpose => typeof purpose === "string" && purpose.length > 10));
});
