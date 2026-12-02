import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("notification cron reports bounded work and Auth metadata update failures", async () => {
  const source = await readFile(
    new URL("../src/app/api/cron/notifications/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /MAX_PAGES = 10/);
  assert.match(source, /summary\.truncated = true/);
  assert.match(source, /summary\.errors === 0 && !summary\.truncated/);
  assert.match(source, /MAX_WORKSPACES_PER_USER \+ 1/);
  assert.match(source, /User workspace notification limit exceeded/);
  assert.match(source, /if \(metadataError\) throw metadataError/);
});
