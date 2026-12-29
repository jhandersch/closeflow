type Method = "GET" | "HEAD" | "POST" | "PATCH" | "PUT" | "DELETE";
type Rules = { tables?: Record<string, readonly Method[]>; rpc?: readonly string[]; auth?: readonly string[] };

// Only the operations used by each server task are permitted by its client.
const scopes = {
  "admin-access": { rpc: ["get_account_access_status", "set_account_access_suspension", "finish_account_integration_revocation", "record_account_auth_ban_state"], auth: ["GET user", "PUT user"] },
  "admin-users": { rpc: ["get_account_access_status", "list_integration_users"], auth: ["GET users"] },
  "admin-overview": { tables: { workspaces: ["HEAD"], profiles: ["HEAD"], leads: ["HEAD"], subscriptions: ["GET"], usage: ["GET"], audit_logs: ["GET", "HEAD"] } },
  "cron-alerts": { tables: { audit_logs: ["GET"] } },
  "cron-retention": { rpc: ["purge_expired_audit_logs"] },
  "cron-automations": { tables: { automations: ["GET"], leads: ["GET", "PATCH"], tasks: ["GET", "POST"], activities: ["POST"], automation_runs: ["POST", "PATCH"] } },
  "cron-notifications": { tables: { workspace_members: ["GET"], leads: ["GET"], activities: ["GET"] }, rpc: ["get_account_access_status"], auth: ["GET users", "PUT user"] },
  "feedback-submit": { tables: { audit_logs: ["POST"] } },
  "feedback-page": { tables: { workspaces: ["GET"] } },
  health: { tables: { workspaces: ["HEAD"] } },
  billing: { tables: { subscriptions: ["GET", "POST", "PATCH"] } },
  "account-delete": { rpc: ["delete_account_data"], auth: ["DELETE user"] },
  "account-status": { rpc: ["get_account_access_status"] },
  integrations: { rpc: ["save_user_integration", "read_user_integration", "list_user_integrations", "list_integration_users", "delete_user_integration", "get_account_access_status"] },
  "email-alert": { rpc: ["get_account_access_status"], auth: ["GET user"] },
  "audit-write": { tables: { audit_logs: ["POST"] } },
  "ai-usage": { tables: { audit_logs: ["POST"] } },
  "rate-limit": { rpc: ["check_rate_limit"] },
} as const satisfies Record<string, Rules>;

export type ServiceScope = keyof typeof scopes;

export function permitsServiceRequest(scope: ServiceScope, method: string, pathname: string): boolean {
  const rules: Rules | undefined = scopes[scope];
  if (!rules) return false;
  const rpc = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(pathname);
  if (rpc) return method === "POST" && Boolean(rules.rpc?.includes(rpc[1]));
  const table = /^\/rest\/v1\/([a-z_]+)$/.exec(pathname);
  if (table) return Boolean(rules.tables?.[table[1]]?.includes(method as Method));
  if (pathname === "/auth/v1/admin/users") return Boolean(rules.auth?.includes(`${method} users`));
  if (/^\/auth\/v1\/admin\/users\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pathname)) {
    return Boolean(rules.auth?.includes(`${method} user`));
  }
  return false;
}

const uuidFilter = (value: string | null) => Boolean(value && /^eq\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value));

// Keep cross-workspace jobs bounded to the filters used by their application paths.
export function permitsServiceQuery(scope: ServiceScope, method: string, path: string, query: URLSearchParams, body?: BodyInit | null): boolean {
  const table = path.startsWith("/rest/v1/") ? path.slice("/rest/v1/".length) : "";
  if (method === "PUT" && path.startsWith("/auth/v1/admin/users/")) {
    try {
      const data = typeof body === "string" ? JSON.parse(body) : null;
      const keys = data && typeof data === "object" ? Object.keys(data) : [];
      if (scope === "admin-access") return keys.length === 1 && keys[0] === "ban_duration";
      if (scope === "cron-notifications") return keys.length === 1 && keys[0] === "user_metadata" &&
        Boolean(data.user_metadata && Object.keys(data.user_metadata).every(key => key === "emailed_alerts"));
    } catch { return false; }
  }
  if (method === "POST" && table === "audit_logs" && ["feedback-submit", "ai-usage"].includes(scope)) {
    try {
      const data = typeof body === "string" ? JSON.parse(body) : null;
      return typeof data?.workspace_id === "string" && data.event_type ===
        (scope === "feedback-submit" ? "feedback.submitted" : "ai.usage") &&
        (scope !== "feedback-submit" || data.actor_user_id === null);
    } catch { return false; }
  }
  if (scope === "feedback-page" && table === "workspaces") {
    return uuidFilter(query.get("id")) && query.get("select") === "name";
  }
  if (scope === "cron-notifications") {
    if (table === "workspace_members") return uuidFilter(query.get("user_id"));
    if (["leads", "activities"].includes(table)) return uuidFilter(query.get("workspace_id"));
  }
  if (scope === "cron-automations") {
    if (table === "automations") return uuidFilter(query.get("workspace_id")) ||
      (query.get("enabled") === "eq.true" && Boolean(query.get("trigger_event")?.startsWith("in.(")));
    if (method === "GET" || (method === "PATCH" && table === "leads")) {
      return uuidFilter(query.get("workspace_id")) && (method !== "PATCH" || uuidFilter(query.get("id")));
    }
    if (method === "PATCH" && table === "automation_runs") {
      return uuidFilter(query.get("automation_id")) && Boolean(query.get("dedupe_key"));
    }
    if (method === "POST") {
      try { return typeof body === "string" && typeof JSON.parse(body)?.workspace_id === "string"; }
      catch { return false; }
    }
  }
  if (scope === "billing" && table === "subscriptions") {
    if (method === "GET") return uuidFilter(query.get("workspace_id"));
    if (method === "PATCH") return Boolean(query.get("stripe_subscription_id")?.startsWith("eq.") || query.get("stripe_customer_id")?.startsWith("eq."));
    if (method === "POST") {
      try { return typeof body === "string" && typeof JSON.parse(body)?.workspace_id === "string"; }
      catch { return false; }
    }
  }
  return true;
}
