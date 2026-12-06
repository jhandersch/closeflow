import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const workflow = await readFile(new URL("../.github/workflows/release-signing.yml", import.meta.url), "utf8");

test("release signing runs only after a GitHub release is published", () => {
  const triggers = workflow.slice(workflow.indexOf("on:"), workflow.indexOf("permissions:"));
  assert.match(triggers, /release:\s*\n\s+types:\s*\[published\]/);
  assert.doesNotMatch(triggers, /pull_request|workflow_dispatch|push:/);
  assert.match(workflow, /^permissions:\s*\{\}\s*$/m);
});

test("unprivileged build creates source archive and full/runtime CycloneDX SBOMs", () => {
  const buildJob = workflow.slice(workflow.indexOf("  build-release-material:"), workflow.indexOf("  sign-and-publish:"));
  assert.match(buildJob, /permissions:\s*\n\s+contents:\s*read/);
  assert.doesNotMatch(buildJob, /id-token:\s*write|contents:\s*write/);
  assert.match(buildJob, /git archive --format=tar\.gz/);
  assert.match(buildJob, /npm sbom --sbom-format cyclonedx > release-material\/sbom-full\.cdx\.json/);
  assert.match(buildJob, /npm sbom --sbom-format cyclonedx --omit=dev > release-material\/sbom-runtime\.cdx\.json/);
  assert.match(buildJob, /sha256sum .* > SHA256SUMS/);
});

test("only the isolated signer receives OIDC and release write permissions", () => {
  const signJob = workflow.slice(workflow.indexOf("  sign-and-publish:"));
  assert.match(signJob, /permissions:\s*\n\s+actions:\s*read\s*\n\s+contents:\s*write\s*\n\s+id-token:\s*write/);
  assert.doesNotMatch(signJob, /actions\/checkout|npm (?:ci|run|sbom)/);
  assert.match(signJob, /cosign sign-blob .*--bundle .*--yes/);
  assert.match(signJob, /cosign verify-blob/);
  assert.match(signJob, /--certificate-identity "\$identity"/);
  assert.match(signJob, /--certificate-oidc-issuer https:\/\/token\.actions\.githubusercontent\.com/);
  assert.match(signJob, /gh release upload "\$RELEASE_TAG" release-material\/\* --clobber/);
});
