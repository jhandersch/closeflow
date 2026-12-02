import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const workflowFiles = [
  "../.github/workflows/ci.yml",
  "../.github/workflows/codeql.yml",
];

test("GitHub Actions third-party and first-party actions are pinned to commit SHAs", async () => {
  for (const file of workflowFiles) {
    const workflow = await readFile(new URL(file, import.meta.url), "utf8");
    const uses = [...workflow.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)].map((match) => match[1]);

    assert.ok(uses.length > 0, `${file} has action references`);
    for (const action of uses) {
      assert.match(
        action,
        /^[^/]+\/[^@]+@[0-9a-f]{40}$/,
        `${file} action ${action} must use an immutable commit SHA`,
      );
    }
  }
});

test("CI runs the production build before unit and security suites", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const buildStep = workflow.indexOf("- name: Production build");
  const unitSuites = workflow.indexOf("- name: Unit and security tests");

  assert.notEqual(buildStep, -1, "CI includes a production build step");
  assert.match(workflow.slice(buildStep, unitSuites), /run:\s*npm run build/);
  assert.ok(buildStep < unitSuites, "CI builds the app before the test suites");
});

test("CI includes profile avatar and hCaptcha security regressions", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");

  assert.match(workflow, /^\s+npm run test:profile-avatar\s*$/m);
  assert.match(workflow, /^\s+npm run test:hcaptcha-auth-contract\s*$/m);
});
