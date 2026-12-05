import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/route";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { readJsonObject } from "@/lib/requestValidation";

export const runtime = "nodejs";

const ALLOWED_EVENTS = new Set([
  "auth.login.succeeded",
  "auth.logout.requested",
]);

export async function POST(request: Request) {
  const { user, error } = await getRouteUser(request);
  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = await checkRateLimit(`security:session-event:${user.id}`, {
    limit: 30,
    windowMs: 60 * 1000,
  });
  if (!limited.success) return rateLimitResponse(limited);

  const body = await readJsonObject(request);
  const eventType = typeof body?.eventType === "string" ? body.eventType : "";
  if (!ALLOWED_EVENTS.has(eventType) || Object.keys(body ?? {}).length !== 1) {
    return NextResponse.json({ error: "Invalid security event." }, { status: 400 });
  }

  const { error: insertError } = await createAdminClient()
    .from("security_events")
    .insert({
      actor_user_id: user.id,
      event_type: eventType,
    });

  if (insertError) {
    console.error("SESSION SECURITY EVENT WRITE ERROR");
    return NextResponse.json(
      { error: "Security event could not be recorded." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  return NextResponse.json(
    { recorded: true },
    { status: 202, headers: { "Cache-Control": "private, no-store" } },
  );
}
