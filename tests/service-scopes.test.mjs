import assert from "node:assert/strict";
import test from "node:test";
import { permitsServiceQuery, permitsServiceRequest } from "../src/lib/supabase/serviceScopes.ts";

const user = "/auth/v1/admin/users/1474e09f-142b-476b-aa75-c95eeac9178b";
test("service tasks permit their declared operations and reject other operations", () => {
  const cases = [
    ["rate-limit", "POST", "/rest/v1/rpc/check_rate_limit", true],
    ["rate-limit", "GET", "/rest/v1/workspaces", false],
    ["health", "HEAD", "/rest/v1/workspaces", true],
    ["health", "GET", "/rest/v1/workspaces", false],
    ["admin-access", "GET", user, true],
    ["admin-access", "DELETE", user, false],
    ["account-delete", "DELETE", user, true],
    ["account-delete", "GET", "/auth/v1/admin/users", false],
    ["integrations", "POST", "/rest/v1/rpc/read_user_integration", true],
    ["integrations", "GET", "/rest/v1/user_integrations", false],
    ["billing", "PATCH", "/rest/v1/subscriptions", true],
    ["billing", "DELETE", "/rest/v1/subscriptions", false],
    ["cron-notifications", "GET", "/rest/v1/leads", true],
    ["cron-notifications", "PATCH", "/rest/v1/leads", false],
    ["cron-automations", "POST", "/rest/v1/activities", true],
    ["cron-automations", "DELETE", "/rest/v1/leads", false],
    ["audit-write", "POST", "/rest/v1/audit_logs", true],
    ["audit-write", "GET", "/rest/v1/audit_logs", false],
    ["feedback-page", "GET", "/rest/v1/workspaces", true],
    ["feedback-page", "POST", "/rest/v1/workspaces", false],
    ["cron-retention", "POST", "/rest/v1/rpc/purge_expired_audit_logs", true],
    ["cron-retention", "POST", "/rest/v1/rpc/delete_account_data", false],
    ["admin-users", "GET", "/auth/v1/admin/users", true],
    ["admin-users", "PUT", user, false],
    ["email-alert", "GET", user, true],
    ["email-alert", "PUT", user, false],
  ];
  for (const [scope, method, path, allowed] of cases) {
    assert.equal(permitsServiceRequest(scope, method, path), allowed, `${scope} ${method} ${path}`);
  }
});

test("workspace jobs require their declared filters and write context", () => {
  const id = "1474e09f-142b-476b-aa75-c95eeac9178b";
  const permits = (scope, method, table, query = {}, body) =>
    permitsServiceQuery(scope, method, `/rest/v1/${table}`, new URLSearchParams(query), body);
  assert.equal(permits("feedback-page", "GET", "workspaces", { id: `eq.${id}`, select: "name" }), true);
  assert.equal(permits("feedback-page", "GET", "workspaces", { select: "name" }), false);
  assert.equal(permits("cron-notifications", "GET", "leads", { workspace_id: `eq.${id}` }), true);
  assert.equal(permits("cron-notifications", "GET", "leads"), false);
  assert.equal(permits("cron-automations", "PATCH", "leads", { workspace_id: `eq.${id}` }), false);
  assert.equal(permits("cron-automations", "PATCH", "leads", { workspace_id: `eq.${id}`, id: `eq.${id}` }), true);
  assert.equal(permits("cron-automations", "POST", "activities", {}, JSON.stringify({ workspace_id: id })), true);
  assert.equal(permits("cron-automations", "POST", "activities", {}, "{}"), false);
  assert.equal(permits("billing", "GET", "subscriptions"), false);
  assert.equal(permits("billing", "PATCH", "subscriptions", { stripe_subscription_id: "eq.sub_test" }), true);
  const auth = "/auth/v1/admin/users/" + id;
  assert.equal(permitsServiceQuery("admin-access", "PUT", auth, new URLSearchParams(), JSON.stringify({ ban_duration: "none" })), true);
  assert.equal(permitsServiceQuery("admin-access", "PUT", auth, new URLSearchParams(), JSON.stringify({ email: "test@example.invalid" })), false);
  assert.equal(permitsServiceQuery("cron-notifications", "PUT", auth, new URLSearchParams(), JSON.stringify({ user_metadata: { emailed_alerts: {} } })), true);
});
