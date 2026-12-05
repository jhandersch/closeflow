import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/route";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { readJsonObject } from "@/lib/requestValidation";
import { safeLog } from "@/lib/security/safeLog";

export const runtime = "nodejs";

const normalizeCode = (value: string) =>
  value.replace(/[^A-Z0-9]/gi, "").toUpperCase();
const hashCode = (userId: string, code: string) =>
  createHash("sha256")
    .update(`${userId}:${normalizeCode(code)}`)
    .digest("hex");

async function recordRecoveryEvent(
  userId: string,
  eventType:
    | "mfa.recovery.started"
    | "mfa.recovery.factor_reset_failed"
    | "mfa.recovery.completed",
  details: Record<string, number | string> = {},
) {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("security_events").insert({
      actor_user_id: userId,
      event_type: eventType,
      details,
    });
    if (error) safeLog.error("MFA RECOVERY AUDIT WRITE ERROR:", error.message);
  } catch (error) {
    safeLog.error("MFA RECOVERY AUDIT WRITE ERROR:", error);
  }
}

export async function POST(request: Request) {
  const { supabase, user, error } = await getRouteUser(request);
  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = await checkRateLimit(`security:mfa-recover:${user.id}`, {
    limit: 3,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.success) return rateLimitResponse(limited);

  const body = await readJsonObject(request);
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!code || code.length > 64) {
    return NextResponse.json({ error: "Invalid recovery code." }, { status: 400 });
  }

  const { data: consumed, error: consumeError } = await supabase.rpc(
    "consume_mfa_recovery_code",
    { p_code_hash: hashCode(user.id, code) },
  );
  if (consumeError) {
    safeLog.error("MFA FACTOR RECOVERY CODE ERROR:", consumeError.message);
    return NextResponse.json({ error: "Could not verify recovery code." }, { status: 503 });
  }
  if (consumed !== true) {
    return NextResponse.json({ error: "Invalid recovery code." }, { status: 400 });
  }
  await recordRecoveryEvent(user.id, "mfa.recovery.started");

  const admin = createAdminClient();
  let factorsData: { factors: Array<{ id: string }> } | null = null;
  try {
    const listed = await admin.auth.admin.mfa.listFactors({ userId: user.id });
    factorsData = listed.data;
    if (listed.error || !factorsData) {
      safeLog.error("MFA FACTOR RECOVERY LIST ERROR:", listed.error?.message);
      await recordRecoveryEvent(user.id, "mfa.recovery.factor_reset_failed", { stage: "list" });
      return NextResponse.json(
        { error: "Recovery code was consumed, but MFA factors could not be reset. Use another unused code or contact support." },
        { status: 503, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  } catch (adminError) {
    safeLog.error("MFA FACTOR RECOVERY LIST ERROR:", adminError);
    await recordRecoveryEvent(user.id, "mfa.recovery.factor_reset_failed", { stage: "list" });
    return NextResponse.json(
      { error: "Recovery code was consumed, but MFA factors could not be reset. Use another unused code or contact support." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  for (const factor of factorsData.factors) {
    try {
      const { error: deleteError } = await admin.auth.admin.mfa.deleteFactor({
        userId: user.id,
        id: factor.id,
      });
      if (deleteError) {
        safeLog.error("MFA FACTOR RECOVERY DELETE ERROR:", deleteError.message);
        await recordRecoveryEvent(user.id, "mfa.recovery.factor_reset_failed", { stage: "delete" });
        return NextResponse.json(
          { error: "Recovery code was consumed, but MFA factors could not be fully reset. Use another unused code or contact support." },
          { status: 503, headers: { "Cache-Control": "private, no-store" } },
        );
      }
    } catch (deleteError) {
      safeLog.error("MFA FACTOR RECOVERY DELETE ERROR:", deleteError);
      await recordRecoveryEvent(user.id, "mfa.recovery.factor_reset_failed", { stage: "delete" });
      return NextResponse.json(
        { error: "Recovery code was consumed, but MFA factors could not be fully reset. Use another unused code or contact support." },
        { status: 503, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  }

  // Factor deletion alone does not revoke already-issued access JWTs. Revoke
  // every Supabase session for this user so active-session RLS gates also reject
  // stale AAL2 tokens immediately after recovery.
  const authorization = request.headers.get("authorization") ?? request.headers.get("Authorization");
  const bearerToken = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  let accessToken = bearerToken;
  if (!accessToken) {
    const { data: { session } } = await supabase.auth.getSession();
    accessToken = session?.access_token ?? null;
  }
  if (!accessToken) {
    await recordRecoveryEvent(user.id, "mfa.recovery.factor_reset_failed", { stage: "session_revoke" });
    return NextResponse.json(
      { error: "MFA factors were reset, but active sessions could not be revoked. Contact support." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  try {
    const { error: revokeError } = await admin.auth.admin.signOut(accessToken, "global");
    if (revokeError && ![401, 403, 404].includes(revokeError.status ?? 0)) {
      safeLog.error("MFA SESSION REVOCATION ERROR:", revokeError.message);
      await recordRecoveryEvent(user.id, "mfa.recovery.factor_reset_failed", { stage: "session_revoke" });
      return NextResponse.json(
        { error: "MFA factors were reset, but active sessions could not be revoked. Contact support." },
        { status: 503, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  } catch (revokeError) {
    safeLog.error("MFA SESSION REVOCATION ERROR:", revokeError);
    await recordRecoveryEvent(user.id, "mfa.recovery.factor_reset_failed", { stage: "session_revoke" });
    return NextResponse.json(
      { error: "MFA factors were reset, but active sessions could not be revoked. Contact support." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  await recordRecoveryEvent(user.id, "mfa.recovery.completed", {
    factors_reset: factorsData.factors.length,
  });

  return NextResponse.json(
    { ok: true, factorsReset: factorsData.factors.length },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
