import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("exports and file operations have abuse controls", async () => {
  const sources = await Promise.all([
    readFile(new URL("../src/app/api/leads/export/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/app/api/customers/export/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/app/api/files/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/app/(dashboard)/files/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/inputLimits.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/app/api/leads/import/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/app/api/customers/import/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/workspaceFilePolicy.ts", import.meta.url), "utf8"),
  ]);
  assert.match(sources[0], /checkRateLimit\(`leads:export:/);
  assert.match(sources[1], /checkRateLimit\(`customers:export:/);
  assert.match(sources[2], /checkRateLimit\(`files:read:/);
  assert.match(sources[2], /checkRateLimit\(`files:delete:/);
  assert.match(sources[2], /file\.size > MAX_WORKSPACE_FILE_BYTES/);
  assert.match(sources[2], /readRequestBodyWithinLimit\(request, MAX_WORKSPACE_UPLOAD_REQUEST_BYTES\)/);
  assert.match(sources[2], /fileEntries\.length !== 1/);
  assert.ok(sources[2].indexOf("readRequestBodyWithinLimit(request") < sources[2].indexOf(".formData()"));
  assert.match(sources[2], /entries\.some\(\(\[key\]\) => key !== "file" && key !== "workspaceId"\)/);
  assert.match(sources[2], /contentType: "application\/octet-stream"/);
  assert.match(sources[2], /"Content-Type": "application\/octet-stream"/);
  assert.doesNotMatch(sources[2], /"Content-Type": data\.type/);
  assert.match(sources[2], /"Content-Disposition": `attachment;/);
  assert.match(sources[2], /"X-Content-Type-Options": "nosniff"/);
  assert.match(sources[2], /isSupportedWorkspaceFile\(file\.name, fileBytes\)/);
  assert.match(sources[2], /requireMfaForWorkspaceRole\(request, supabase, workspaceId, user\.id\)/);
  assert.match(sources[2], /adminSupabase\.storage\.from\(BUCKET\)\.upload\(path, file/);
  assert.match(sources[2], /adminSupabase\.storage\.from\(BUCKET\)\.remove\(\[path\]\)/);
  assert.match(sources[2], /status: 415/);
  assert.match(sources[3], /accept="\.pdf,\.png,\.jpg,\.jpeg,\.txt"/);
  assert.match(sources[3], /isSupportedWorkspaceFile\(file\.name/);
  assert.match(sources[7], /SUPPORTED_WORKSPACE_FILE_EXTENSIONS = \["pdf", "png", "jpg", "jpeg", "txt"\]/);
  assert.match(sources[7], /TextDecoder\("utf-8", \{ fatal: true \}\)/);
  assert.match(sources[3], /file\.size > MAX_WORKSPACE_FILE_BYTES/);
  assert.match(sources[3], /Maximum file size: 4 MiB/);
  assert.match(sources[4], /MAX_WORKSPACE_FILE_BYTES = 4 \* 1024 \* 1024/);
  assert.match(sources[4], /MAX_CSV_IMPORT_BYTES = 4 \* 1024 \* 1024/);
  assert.match(sources[5], /Buffer\.byteLength\(await request\.clone\(\)\.text\(\), "utf8"\)/);
  assert.match(sources[6], /Buffer\.byteLength\(await request\.clone\(\)\.text\(\), "utf8"\)/);
  assert.match(sources[5], /Buffer\.byteLength\(csvText, "utf8"\) > MAX_CSV_IMPORT_BYTES/);
  assert.match(sources[6], /Buffer\.byteLength\(csvText, "utf8"\) > MAX_CSV_IMPORT_BYTES/);
});
