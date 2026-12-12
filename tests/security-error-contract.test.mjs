import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("invite acceptance does not expose unexpected exception messages", async () => {
  const source = await readFile(
    new URL("../src/app/api/workspaces/invite/accept/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /error: "The invitation could not be accepted\."/);
  assert.match(source, /confirmationRequired/);
  assert.doesNotMatch(
    source,
    /error:\s*error instanceof Error\s*\?\s*error\.message/,
  );
});

test("email provider errors are not serialized into runtime logs or returned to callers", async () => {
  const mailer = await readFile(new URL("../src/lib/email.ts", import.meta.url), "utf8");
  const inviteRoute = await readFile(new URL("../src/app/api/workspaces/invite/route.ts", import.meta.url), "utf8");

  assert.doesNotMatch(mailer, /JSON\.stringify\(error|console\.error\([^\n]*error(?:\.|\s*[,)])/i);
  assert.doesNotMatch(mailer, /throw new Error\(error\.message\)/);
  assert.match(mailer, /Email delivery failed \(workspace invite\)\./);
  assert.match(mailer, /Email delivery failed \(operator alert\)\./);
  assert.match(mailer, /Email delivery failed \(notification\)\./);
  assert.match(inviteRoute, /catch\s*\{\s*console\.error\("Workspace invite email delivery failed\."\)/);
  assert.doesNotMatch(inviteRoute, /console\.error\("INVITE EMAIL ERROR:",\s*emailError\)/);
});
