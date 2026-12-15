import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser, requireAal2 } from "@/lib/supabase/route";
import { isPlatformAdminUser } from "@/lib/platformAdmin";
import { isUuid, readJsonObject } from "@/lib/requestValidation";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";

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
  const admin = createAdminClient();
  const target = await admin.auth.admin.getUserById(body.user_id);
  if (target.error || !target.data.user) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  if (isPlatformAdminUser(target.data.user)) {
    return NextResponse.json({ error: "Platform admin access must be managed separately." }, { status: 403 });
  }
  const result = await admin.rpc("set_account_access_suspension", {
    p_target_user_id: body.user_id,
    p_actor_user_id: user.id,
    p_suspended: body.suspended,
    p_reason: body.reason,
  });
  if (result.error) return NextResponse.json({ error: "Could not change account access." }, { status: 503 });
  return NextResponse.json({ suspended: body.suspended, changed: result.data === true });
}
