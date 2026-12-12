import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const packageLock = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"));

test("deprecated Supabase Auth Helpers are absent while the SSR package remains", () => {
  assert.equal(packageJson.dependencies["@supabase/auth-helpers-nextjs"], undefined);
  assert.equal(packageLock.packages[""].dependencies["@supabase/auth-helpers-nextjs"], undefined);
  assert.equal(packageLock.packages["node_modules/@supabase/auth-helpers-nextjs"], undefined);
  assert.ok(packageJson.dependencies["@supabase/ssr"]);
  assert.equal(packageLock.packages[""].dependencies["@supabase/ssr"], packageJson.dependencies["@supabase/ssr"]);
});
