import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("production framework configuration suppresses framework identity and applies baseline headers", async () => {
  const config = await read("../next.config.ts");

  assert.match(config, /poweredByHeader:\s*false/);
  assert.match(config, /Strict-Transport-Security/);
  assert.match(config, /process\.env\.NODE_ENV\s*===\s*"production"/);
  assert.match(config, /X-Content-Type-Options/);
  assert.match(config, /X-Frame-Options/);
  assert.match(config, /Content-Security-Policy/);
});

test("repository ignores local environment files and CI builds with inert placeholder credentials", async () => {
  const [ignore, workflow] = await Promise.all([
    read("../.gitignore"),
    read("../.github/workflows/ci.yml"),
  ]);

  assert.match(ignore, /^\.env\*/m);
  assert.match(workflow, /NEXT_PUBLIC_SUPABASE_URL:\s*https:\/\/supabase\.dast\.invalid/);
  assert.match(workflow, /SUPABASE_SERVICE_ROLE_KEY:\s*sb_secret_dast_placeholder/);
  assert.match(workflow, /RESEND_API_KEY:\s*re_dast_placeholder/);
});
