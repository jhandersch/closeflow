import { NextResponse } from "next/server";
import type { AccountAccessStatus } from "@/lib/accountAccess";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser, requireAal2 } from "@/lib/supabase/route";
import { isPlatformAdminUser } from "@/lib/platformAdmin";
import { isUuid, readJsonObject } from "@/lib/requestValidation";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { cleanSuspendedIntegrations } from "@/lib/integrations/accountCleanup";
import { loadIntegration, loadIntegrationStatus } from "@/lib/integrations/store";
import { revokeGoogleToken, type GoogleCredentials } from "@/lib/integrations/google";
import { prepareAccountAuthRestore, suspendAccountAuth } from "@/lib/accountAuthSuspension";

export async function POST(request: Request) {
  const { supabase, user, error } = await getRouteUser(request);
  if (error || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isPlatformAdminUser(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const aal = await requireAal2(request, supabase);
  if (!aal.ok) return NextResponse.json({ error: aal.message }, { status: aal.status });
  const limit = await checkRateLimit(`admin:account-access:${user.id}`, { limit: 20, windowMs: 600_000 });
  if (!limit.success) return rateLimitResponse(limit);
  const body = await readJsonObject(request);
  if (!body || typeof body.user_id !== "string" || !isUuid(body.user_id)
    || typeof body.suspended !== "boolean" || typeof body.reason !== "string"
    || (body.suspended ? !["offboarding", "security"].includes(String(body.reason)) : body.reason !== "correction")) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (body.user_id === user.id) return NextResponse.json({ error: "Cannot change your own access." }, { status: 403 });
  const admin = createAdminClient("admin-access");
  const target = await admin.auth.admin.getUserById(body.user_id);
  if (target.error || !target.data.user) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  if (isPlatformAdminUser(target.data.user)) {
    return NextResponse.json({ error: "Platform admin access must be managed separately." }, { status: 403 });
  }
  if (!body.suspended) {
    const status = await admin.rpc("get_account_access_status", { p_users: [body.user_id] }).maybeSingle();
    if (status.error) return NextResponse.json({ error: "Could not verify account access." }, { status: 503 });
    if (!status.data || (status.data as AccountAccessStatus).resumed_at) {
      return NextResponse.json({ suspended: false, changed: false, integration_cleanup: "complete", auth_suspension: "complete" });
    }
    try {
      if ((await loadIntegrationStatus(body.user_id)).length) {
        return NextResponse.json({ error: "Integration cleanup is required before restoring access." }, { status: 409 });
      }
    } catch {
      return NextResponse.json({ error: "Could not verify integration cleanup." }, { status: 503 });
    }
    if (!await prepareAccountAuthRestore(admin, body.user_id, user.id)) {
      return NextResponse.json({ error: "Auth suspension needs review before restoring access." }, { status: 409 });
    }
  }
  const result = await admin.rpc("set_account_access_suspension", {
    p_target_user_id: body.user_id,
    p_actor_user_id: user.id,
    p_suspended: body.suspended,
    p_reason: body.reason,
  });
  if (result.error?.code === "55000") {
    return NextResponse.json({ error: "Integration cleanup is required before restoring access." }, { status: 409 });
  }
  if (result.error) return NextResponse.json({ error: "Could not change account access." }, { status: 503 });
  const authSuspension = body.suspended ? await suspendAccountAuth(admin, body.user_id, user.id, body.reason as "offboarding" | "security") : "complete";
  const cleanup = body.suspended ? await cleanSuspendedIntegrations({
    list: () => loadIntegrationStatus(body.user_id as string),
    revokeGoogle: async () => {
      const integration = await loadIntegration<GoogleCredentials>(body.user_id as string, "google", true);
      if (!integration) return;
      await revokeGoogleToken(integration.credentials.refreshToken);
    },
    finish: async (provider) => {
      const { error } = await admin.rpc("finish_account_integration_revocation", {
        p_target_user_id: body.user_id,
        p_actor_user_id: user.id,
        p_provider: provider,
        p_reason: body.reason,
      });
      if (error) throw new Error("Could not record integration cleanup.");
    },
  }) : "complete";
  return NextResponse.json({ suspended: body.suspended, changed: result.data === true, integration_cleanup: cleanup, auth_suspension: authSuspension });
}
