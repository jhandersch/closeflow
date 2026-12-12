import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const workflowFiles = [
  "../.github/workflows/ci.yml",
  "../.github/workflows/codeql.yml",
  "../.github/workflows/release-signing.yml",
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

test("GitHub workflows use explicit least-privilege permissions and no Vercel deploy token", async () => {
  const [ci, codeql, healthCheck, releaseSigning] = await Promise.all([
    readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"),
    readFile(new URL("../.github/workflows/codeql.yml", import.meta.url), "utf8"),
    readFile(new URL("../.github/workflows/health-check.yml", import.meta.url), "utf8"),
    readFile(new URL("../.github/workflows/release-signing.yml", import.meta.url), "utf8"),
  ]);

  assert.match(ci, /^permissions:\s*\n\s+contents:\s*read\s*$/m);
  assert.match(codeql, /^permissions:\s*\n\s+contents:\s*read\s+security-events:\s*write\s*$/m);
  assert.match(healthCheck, /^permissions:\s*\{\}\s*$/m);
  assert.match(releaseSigning, /^permissions:\s*\{\}\s*$/m);
  assert.match(releaseSigning, /build-release-material:[\s\S]*?permissions:\s*\n\s+contents:\s*read/);
  assert.match(releaseSigning, /sign-and-publish:[\s\S]*?permissions:\s*\n\s+actions:\s*read\s+contents:\s*write\s+id-token:\s*write/);
  assert.doesNotMatch(`${ci}\n${codeql}\n${healthCheck}\n${releaseSigning}`, /VERCEL_(?:TOKEN|ORG_ID|PROJECT_ID)|vercel deploy/i);
});

test("CI runs the production build before unit and security suites", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const buildStep = workflow.indexOf("- name: Production build");
  const unitSuites = workflow.indexOf("- name: Unit and security tests");

  assert.notEqual(buildStep, -1, "CI includes a production build step");
  assert.match(workflow.slice(buildStep, unitSuites), /run:\s*npm run build/);
  assert.ok(buildStep < unitSuites, "CI builds the app before the test suites");
});

test("CI uses non-production provider placeholders for build and local DAST", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const serviceRolePlaceholders = workflow.match(/^\s+SUPABASE_SERVICE_ROLE_KEY:\s*sb_secret_dast_placeholder\s*$/gm) || [];
  const resendPlaceholders = workflow.match(/^\s+RESEND_API_KEY:\s*re_dast_placeholder\s*$/gm) || [];

  assert.equal(serviceRolePlaceholders.length, 2, "build and DAST server each receive a dummy server key");
  assert.equal(resendPlaceholders.length, 2, "build and DAST server each receive a dummy email key");
});

test("CI includes profile avatar and hCaptcha security regressions", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");

  assert.match(workflow, /^\s+npm run test:profile-avatar\s*$/m);
  assert.match(workflow, /^\s+npm run test:hcaptcha-auth-contract\s*$/m);
});

test("CI includes the workspace file type and signature policy suite", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.match(workflow, /^\s+npm run test:workspace-file-policy\s*$/m);
});

test("CI includes the public crawler route policy suite", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.match(workflow, /^\s+npm run test:public-crawler-policy\s*$/m);
});

test("CI runs the Supabase auth dependency policy contract", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.match(workflow, /^\s+npm run test:supabase-auth-dependency-policy\s*$/m);
});

test("CI runs the release signing policy contract", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.match(workflow, /^\s+npm run test:release-signing-contract\s*$/m);
});

test("CI archives full-build and production-runtime CycloneDX SBOMs", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");

  assert.match(workflow, /name: SBOM \(full build dependency tree\)[\s\S]*?npm sbom --sbom-format cyclonedx > sbom-full\.cdx\.json/);
  assert.match(workflow, /name: sbom-full[\s\S]*?path: sbom-full\.cdx\.json[\s\S]*?retention-days: 90/);
  assert.match(workflow, /name: SBOM \(production runtime\)[\s\S]*?npm sbom --sbom-format cyclonedx --omit=dev > sbom-runtime\.cdx\.json/);
  assert.match(workflow, /name: sbom-runtime[\s\S]*?path: sbom-runtime\.cdx\.json[\s\S]*?retention-days: 90/);
});

test("CI runs a pinned passive ZAP baseline scan against the local production build", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");

  assert.match(workflow, /Start production server for DAST/);
  assert.match(workflow, /npm run start -- --hostname 127\.0\.0\.1 --port 3000/);
  assert.match(workflow, /ZAP passive baseline scan/);
  assert.match(workflow, /docker run --rm --network host/);
  assert.match(workflow, /zaproxy\/zap-stable@sha256:[0-9a-f]{64}/);
  assert.match(workflow, /zap-baseline\.py -t http:\/\/127\.0\.0\.1:3000 -I -m 1 \\\s+-r report\.html -J report\.json/);
  assert.match(workflow, /test -s "\$RUNNER_TEMP\/zap\/report\.html"/);
  assert.match(workflow, /test -s "\$RUNNER_TEMP\/zap\/report\.json"/);
  assert.match(workflow, /name: zap-baseline-report[\s\S]*retention-days: 30/);
});

test("CI smoke-tests crawler metadata routes before the passive DAST scan", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const start = workflow.indexOf("- name: Crawler metadata smoke");
  const dast = workflow.indexOf("- name: ZAP passive baseline scan");

  assert.notEqual(start, -1, "CI verifies robots.txt and sitemap.xml over HTTP");
  assert.ok(dast > start, "crawler smoke runs before ZAP");
  const smoke = workflow.slice(start, dast);
  assert.match(smoke, /curl --fail --silent --show-error http:\/\/127\.0\.0\.1:3000\/robots\.txt/);
  assert.match(smoke, /curl --fail --silent --show-error http:\/\/127\.0\.0\.1:3000\/sitemap\.xml/);
  assert.match(smoke, /Disallow: \/api\//);
  assert.match(smoke, /Sitemap: https:\/\/closeflowapp\.de\/sitemap\.xml/);
  assert.match(smoke, /Sitemap must not advertise private CRM or API routes/);
});
