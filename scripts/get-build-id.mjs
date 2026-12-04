import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const FULL_GIT_SHA = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i;
const DEFAULT_GIT_PATH = fileURLToPath(new URL("../.git", import.meta.url));

function validateRevision(value, source) {
  if (!FULL_GIT_SHA.test(value)) {
    throw new Error(`${source} must be a full 40- or 64-character Git commit SHA`);
  }
  return value.toLowerCase();
}

function readLocalGitRevision(gitPath) {
  let gitDirectory = gitPath;
  if (statSync(gitPath).isFile()) {
    const pointer = readFileSync(gitPath, "utf8").trim();
    const match = pointer.match(/^gitdir:\s*(.+)$/i);
    if (!match) throw new Error("The .git worktree pointer is invalid");
    gitDirectory = isAbsolute(match[1]) ? match[1] : resolve(dirname(gitPath), match[1]);
  }

  const head = readFileSync(join(gitDirectory, "HEAD"), "utf8").trim();
  if (FULL_GIT_SHA.test(head)) return head;

  const refMatch = head.match(/^ref:\s*(.+)$/);
  if (!refMatch) throw new Error("Could not read the checked-out Git revision");
  const ref = refMatch[1];
  const looseRefPath = join(gitDirectory, ...ref.split("/"));
  if (existsSync(looseRefPath)) return readFileSync(looseRefPath, "utf8").trim();

  const packedRefsPath = join(gitDirectory, "packed-refs");
  if (existsSync(packedRefsPath)) {
    for (const line of readFileSync(packedRefsPath, "utf8").split(/\r?\n/)) {
      const packedRef = line.match(/^([0-9a-f]{40}(?:[0-9a-f]{24})?)\s+(.+)$/i);
      if (packedRef?.[2] === ref) return packedRef[1];
    }
  }

  throw new Error(`Could not resolve the checked-out Git ref ${ref}`);
}

export function getBuildId(env = process.env, gitPath = DEFAULT_GIT_PATH) {
  const vercelRevision = env.VERCEL_GIT_COMMIT_SHA;
  if (vercelRevision !== undefined) return validateRevision(vercelRevision, "VERCEL_GIT_COMMIT_SHA");

  const githubRevision = env.GITHUB_SHA;
  if (githubRevision !== undefined) return validateRevision(githubRevision, "GITHUB_SHA");

  return validateRevision(readLocalGitRevision(gitPath), "local Git HEAD");
}
