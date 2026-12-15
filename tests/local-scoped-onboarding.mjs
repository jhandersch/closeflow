import { localFixtures } from "./local-fixtures.mjs";
// Local-only functional test of the narrowly scoped onboarding operation.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

if (process.env.CLOSEFLOW_LOCAL_ONBOARDING_TEST !== "1") throw new Error("Local test opt-in required.");
process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname) || !publicKey || !serviceKey) {
  throw new Error("Local Supabase configuration required.");
}
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, serviceKey, options);
const ids = [];
const operation = "create_workspace_with_onboarding";
const payload = (suffix, mode = "lead") => ({
  p_name: `Local onboarding ${suffix}`, p_slug: `local-onboarding-${suffix}`,
  p_industry: null, p_size: null, p_mode: mode,
  p_lead_name: mode === "lead" ? "Test Lead" : null,
  p_lead_company: mode === "lead" ? "Test Company" : null,
  p_lead_status: mode === "lead" ? "new" : null,
  p_lead_value: mode === "lead" ? 1500 : null,
});
async function createUser() {
  const email = `closeflow-onboarding-${randomUUID()}@example.invalid`;
  const password = `Cf_${randomUUID()}_R8!`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  ids.push(created.data.user.id);
  const client = createClient(url, publicKey, options);
  assert.ifError((await client.auth.signInWithPassword({ email, password })).error);
  return { id: created.data.user.id, client };
}
try {
  const a = await createUser();
  const b = await createUser();
  const suffix = randomUUID();
  const invalid = await a.client.rpc(operation, { ...payload(suffix), p_lead_status: "invalid" });
  assert.ok(invalid.error);
  const before = await localFixtures.from("workspaces").select("id").eq("owner_id", a.id);
  assert.ifError(before.error);
  assert.equal(before.data.length, 0, "invalid input must leave no workspace");
  const created = await a.client.rpc(operation, payload(suffix));
  assert.ifError(created.error);
  const workspaceId = created.data[0].workspace_id;
  const membership = await localFixtures.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", a.id).single();
  assert.ifError(membership.error);
  assert.equal(membership.data.role, "owner");
  const profile = await localFixtures.from("profiles").select("company_name").eq("id", a.id).single();
  assert.ifError(profile.error);
  assert.equal(profile.data.company_name, payload(suffix).p_name);
  const lead = await localFixtures.from("leads").select("user_id, name, value").eq("workspace_id", workspaceId).single();
  assert.ifError(lead.error);
  assert.equal(lead.data.user_id, a.id);
  assert.equal(lead.data.name, "Test Lead");
  assert.equal(Number(lead.data.value), 1500);
  assert.ok((await a.client.rpc(operation, payload(randomUUID()))).error, "repeat setup must be rejected");
  const demo = await b.client.rpc(operation, payload(randomUUID(), "demo"));
  assert.ifError(demo.error);
  const demoLeads = await localFixtures.from("leads").select("id").eq("workspace_id", demo.data[0].workspace_id);
  assert.ifError(demoLeads.error);
  assert.equal(demoLeads.data.length, 0);
  const foreign = await b.client.from("workspaces").select("id").eq("id", workspaceId);
  assert.ifError(foreign.error);
  assert.equal(foreign.data.length, 0);
  const anonymous = createClient(url, publicKey, options);
  assert.ok((await anonymous.rpc(operation, payload(randomUUID()))).error);
  console.log("PASS scoped onboarding, atomic validation, ownership, repeat and anonymous access");
} finally {
  let failed = false;
  for (const id of ids) {
    const removed = await localFixtures.from("workspaces").delete().eq("owner_id", id);
    if (removed.error) failed = true;
    if ((await admin.auth.admin.deleteUser(id)).error) failed = true;
  }
  if (failed) throw new Error("Local synthetic fixture cleanup failed.");
}
