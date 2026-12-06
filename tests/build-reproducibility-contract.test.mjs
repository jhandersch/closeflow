import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { getBuildId } from "../scripts/get-build-id.mjs";

const githubSha = "1234567890abcdef1234567890abcdef12345678";
const vercelSha = "abcdef1234567890abcdef1234567890abcdef12";

test("Next build ID follows Vercel's source commit SHA", () => {
  assert.equal(getBuildId({ VERCEL_GIT_COMMIT_SHA: vercelSha, GITHUB_SHA: githubSha }), vercelSha);
});

test("Next build ID falls back to GitHub Actions or the checked-out Git revision", () => {
  assert.equal(getBuildId({ GITHUB_SHA: githubSha }), githubSha);
});

test("Next build ID reads detached, loose-ref and packed-ref Git checkouts without spawning tools", async () => {
  const directory = await mkdtemp(join(tmpdir(), "closeflow-build-id-"));
  const gitDirectory = join(directory, ".git");
  try {
    await mkdir(join(gitDirectory, "refs", "heads"), { recursive: true });
    await writeFile(join(gitDirectory, "HEAD"), "ref: refs/heads/main\n");
    await writeFile(join(gitDirectory, "refs", "heads", "main"), `${githubSha}\n`);
    assert.equal(getBuildId({}, gitDirectory), githubSha);

    await rm(join(gitDirectory, "refs", "heads", "main"));
    await writeFile(join(gitDirectory, "packed-refs"), `# packed refs\n${vercelSha} refs/heads/main\n`);
    assert.equal(getBuildId({}, gitDirectory), vercelSha);

    await writeFile(join(gitDirectory, "HEAD"), `${githubSha}\n`);
    assert.equal(getBuildId({}, gitDirectory), githubSha);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("build revision must be a full SHA rather than a mutable branch name", () => {
  assert.throws(() => getBuildId({ VERCEL_GIT_COMMIT_SHA: "main" }), /full 40- or 64-character Git commit SHA/);
  assert.throws(() => getBuildId({ GITHUB_SHA: "1234" }), /full 40- or 64-character Git commit SHA/);
});

test("CI checks the commit-derived Next build ID and reproducible Git source archive", async () => {
  const [config, workflow] = await Promise.all([
    readFile(new URL("../next.config.ts", import.meta.url), "utf8"),
    readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"),
  ]);

  assert.match(config, /generateBuildId:\s*async\s*\(\)\s*=>\s*getBuildId\(\)/);
  assert.match(workflow, /test\s+"\$\(cat \.next\/BUILD_ID\)"\s+=\s+"\$GITHUB_SHA"/);
  assert.match(workflow, /git archive --format=tar\.gz --prefix="closeflow-\$\{GITHUB_SHA\}\/" "\$GITHUB_SHA"/);
  assert.match(workflow, /cmp --silent "\$archive_one" "\$archive_two"/);
  assert.match(workflow, /name: reproducible-source-archive/);
  assert.match(workflow, /npm run test:build-reproducibility-contract/);
});

test("release signing reuses the commit-scoped archive prefix and checks its build ID", async () => {
  const workflow = await readFile(new URL("../.github/workflows/release-signing.yml", import.meta.url), "utf8");
  assert.match(workflow, /test\s+"\$\(cat \.next\/BUILD_ID\)"\s+=\s+"\$GITHUB_SHA"/);
  assert.match(workflow, /git archive --format=tar\.gz --prefix="closeflow-\$\{GITHUB_SHA\}\/" "\$GITHUB_SHA"/);
  assert.match(workflow, /cmp --silent "\$archive_one" "\$archive_two"/);
});
