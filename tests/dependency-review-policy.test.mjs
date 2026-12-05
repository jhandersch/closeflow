import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const [dependabot, ci, policy, packageJson, packageLock] = await Promise.all([
  readFile(new URL("../.github/dependabot.yml", import.meta.url), "utf8"),
  readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"),
  readFile(new URL("../docs/security-policy.md", import.meta.url), "utf8"),
  readFile(new URL("../package.json", import.meta.url), "utf8").then(JSON.parse),
  readFile(new URL("../package-lock.json", import.meta.url), "utf8").then(JSON.parse),
]);

test("Dependabot schedules npm and GitHub Actions updates weekly", () => {
  assert.equal((dependabot.match(/package-ecosystem:/g) || []).length, 2);
  assert.equal((dependabot.match(/interval:\s*"weekly"/g) || []).length, 2);
  assert.match(dependabot, /package-ecosystem:\s*"npm"[\s\S]*?directory:\s*"\/"[\s\S]*?interval:\s*"weekly"/);
  assert.match(dependabot, /package-ecosystem:\s*"github-actions"[\s\S]*?directory:\s*"\/"[\s\S]*?interval:\s*"weekly"/);
  assert.match(dependabot, /open-pull-requests-limit:\s*5/);
  assert.match(dependabot, /update-types:\s*\["minor",\s*"patch"\]/);
});

test("CI audits production dependencies and retains license and SBOM checks", () => {
  assert.match(ci, /npm audit --omit=dev --audit-level=high/);
  assert.match(ci, /node scripts\/check-licenses\.mjs/);
  assert.match(ci, /npm sbom --sbom-format cyclonedx > sbom-full\.cdx\.json/);
  assert.match(ci, /npm sbom --sbom-format cyclonedx --omit=dev > sbom-runtime\.cdx\.json/);
  assert.match(ci, /npm run test:dependency-review-policy/);
  assert.equal(packageJson.scripts["test:dependency-review-policy"], "node --test-isolation=none --test tests/dependency-review-policy.test.mjs");
  assert.equal(packageLock.lockfileVersion, 3);
});

test("dependency review policy defines remediation, routine review, and expiring exceptions", () => {
  assert.match(policy, /innerhalb von 7 Tagen behoben/);
  assert.match(policy, /Kompatibilitätsprüfung/);
  assert.match(policy, /Monatlich offene Dependabot-\/Snyk-Befunde/);
  assert.match(policy, /vierteljährlich Paketbestand/);
  assert.match(policy, /Ablaufdatum im Risk Register/);
});
