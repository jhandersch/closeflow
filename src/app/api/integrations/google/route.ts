import { NextResponse } from "next/server";

import { isEncryptionConfigured, signOAuthState } from "@/lib/integrations/crypto";
import { buildGoogleAuthUrl, getGoogleConfig, revokeGoogleToken, type GoogleCredentials } from "@/lib/integrations/google";
import { deleteIntegration, loadIntegration } from "@/lib/integrations/store";
import { getRouteUser, loadWorkspaceForUser } from "@/lib/supabase/route";
import { recordAuditEvent } from "@/lib/auditLog";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { safeLog } from "@/lib/security/safeLog";

export async function GET(request: Request) {
  const { user, error } = await getRouteUser(request);
  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await checkRateLimit(`google:connect:${user.id}`, { limit: 10, windowMs: 15 * 60 * 1000 });
  if (!limited.success) return rateLimitResponse(limited);
  const config = getGoogleConfig();
  if (!config || !isEncryptionConfigured()) {
    return NextResponse.json({ error: "Google integration is not configured." }, { status: 503 });
  }
  return NextResponse.json({ url: buildGoogleAuthUrl(config, signOAuthState(user.id)) });
}

export async function DELETE(request: Request) {
  const { user, error, supabase } = await getRouteUser(request);
  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const limited = await checkRateLimit(`google:disconnect:${user.id}`, { limit: 10, windowMs: 15 * 60 * 1000 });
  if (!limited.success) return rateLimitResponse(limited);
  try {
    const existing = await loadIntegration<GoogleCredentials>(user.id, "google");
    if (existing && !(await revokeGoogleToken(existing.credentials.refreshToken))) {
      return NextResponse.json(
        { error: "Google access could not be revoked. The connection is still stored; retry or revoke access in your Google account settings." },
        { status: 502 },
      );
    }
    await deleteIntegration(user.id, "google");
  } catch (deleteError) {
    safeLog.error("Google integration delete failed:", deleteError);
    return NextResponse.json({ error: "Could not disconnect Google." }, { status: 500 });
  }
  const { workspace } = await loadWorkspaceForUser(supabase, user.id);
  if (workspace?.id) {
    await recordAuditEvent({
      workspaceId: workspace.id,
      actorUserId: user.id,
      eventType: "integration.disconnected",
      payload: { provider: "google" },
    });
  }
  return NextResponse.json({ ok: true });
}
