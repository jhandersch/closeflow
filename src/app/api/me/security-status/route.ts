import { NextResponse } from "next/server";
import { isPlatformAdminUser } from "@/lib/platformAdmin";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { getRequestAal, getRouteUser } from "@/lib/supabase/route";
import { safeLog } from "@/lib/security/safeLog";

export const runtime = "nodejs";

type MfaApi = {
  listFactors?: () => Promise<{
    data: { totp?: Array<{ status?: string }> } | null;
    error: { message?: string } | null;
  }>;
};

export async function GET(request: Request) {
  const { supabase, user, error } = await getRouteUser(request);
  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = await checkRateLimit(`security:status:${user.id}`, {
    limit: 60,
    windowMs: 10 * 60 * 1000,
  });
  if (!limited.success) return rateLimitResponse(limited);

  const [{ data: memberships, error: membershipError }, aal] = await Promise.all([
    supabase
      .from("workspace_members")
      .select("role")
      .eq("user_id", user.id),
    getRequestAal(request, supabase),
  ]);

  if (membershipError) {
    safeLog.error("SECURITY STATUS MEMBERSHIP ERROR:", membershipError.message);
    return NextResponse.json(
      { error: "Could not determine account security requirements." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const hasPrivilegedWorkspaceRole = (memberships || []).some((membership) =>
    ["owner", "admin", "sales_manager"].includes(String(membership.role).toLowerCase()),
  );
  const requiresMfa = hasPrivilegedWorkspaceRole || isPlatformAdminUser(user);
  if (!requiresMfa) {
    return NextResponse.json(
      { requiresMfa: false, hasVerifiedTotp: false, aal },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const mfaApi = (supabase.auth as unknown as { mfa?: MfaApi }).mfa;
  if (!mfaApi?.listFactors) {
    return NextResponse.json(
      { error: "MFA status is unavailable." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const { data: factorsData, error: factorsError } = await mfaApi.listFactors();
  if (factorsError || !factorsData) {
    safeLog.error("SECURITY STATUS MFA ERROR:", factorsError?.message);
    return NextResponse.json(
      { error: "Could not determine MFA enrollment status." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const hasVerifiedTotp = (factorsData.totp || []).some(
    (factor) => factor.status === "verified",
  );
  return NextResponse.json(
    {
      requiresMfa,
      hasVerifiedTotp,
      aal,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
