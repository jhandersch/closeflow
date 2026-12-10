import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const routeUrl = new URL("../src/lib/supabase/route.ts", import.meta.url);
const middlewareUrl = new URL("../src/lib/supabase/middleware.ts", import.meta.url);

test("server route identity is verified by Supabase Auth", async () => {
  const source = await readFile(routeUrl, "utf8");
  assert.match(source, /supabase\.auth\.getUser\(\)/);
  assert.match(source, /global:\s*\{\s*headers:\s*\{\s*Authorization:\s*`Bearer \$\{bearerToken\}`/);
  assert.match(source, /persistSession:\s*false/);
  assert.match(source, /autoRefreshToken:\s*false/);
});

test("cookie middleware validates the session with Supabase Auth", async () => {
  const source = await readFile(middlewareUrl, "utf8");
  assert.match(source, /await supabase\.auth\.getUser\(\)/);
});

test("decoded AAL claim cannot grant AAL2 without an active server-side session", async () => {
  const source = await readFile(routeUrl, "utf8");
  assert.match(source, /decodeJwtPayload\(token\)/);
  assert.match(source, /payload\?\.aal !== "aal2"/);
  assert.match(source, /supabase\.rpc\("has_active_aal2_session"\)/);
  assert.match(source, /!error && activeSession === true\s*\?\s*"aal2"\s*:\s*"aal1"/);
});
