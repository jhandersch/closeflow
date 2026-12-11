import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("workspace file writes go through the validated server route", async () => {
  const [route, migration] = await Promise.all([
    readFile(new URL("../src/app/api/files/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../supabase/migrations/20261210130000_route_workspace_file_writes_through_server.sql", import.meta.url), "utf8"),
  ]);

  assert.match(route, /import \{ createAdminClient \} from "@\/lib\/supabase\/admin"/);
  assert.match(route, /requireMfaForWorkspaceRole\(request, supabase, workspaceId, user\.id\)/);
  assert.match(route, /adminSupabase\.storage\.from\(BUCKET\)\.upload\(path, file/);
  assert.match(route, /adminSupabase\.storage\.from\(BUCKET\)\.remove\(\[path\]\)/);
  assert.doesNotMatch(route, /supabase\.storage\.from\(BUCKET\)\.(upload|remove)\(/);
  assert.match(route, /isSupportedWorkspaceFile\(file\.name, fileBytes\)/);
  assert.ok(route.indexOf("isSupportedWorkspaceFile(file.name, fileBytes)") < route.indexOf("adminSupabase.storage.from(BUCKET).upload(path, file"));

  assert.match(route, /crypto\.randomUUID\(\).*safeFilename\(file\.name\)/);
  assert.match(route, /path\.startsWith\(`\$\{workspaceId\}\/`\) \|\| path\.includes\("\.\."\)/);
  assert.match(route, /"Content-Type": "application\/octet-stream"/);
  assert.match(route, /"Content-Disposition": `attachment; filename\*=UTF-8''\$\{encodeURIComponent\(filename\)\}`/);
  assert.match(route, /"Cache-Control": "private, no-store"/);
  assert.match(route, /"X-Content-Type-Options": "nosniff"/);

  assert.match(migration, /as restrictive\s+for insert to authenticated\s+with check \(bucket_id <> 'closeflow-files'\)/i);
  assert.match(migration, /as restrictive\s+for delete to authenticated\s+using \(bucket_id <> 'closeflow-files'\)/i);
  assert.match(migration, /as restrictive\s+for update to authenticated\s+using \(bucket_id <> 'closeflow-files'\)\s+with check \(bucket_id <> 'closeflow-files'\)/i);
});
