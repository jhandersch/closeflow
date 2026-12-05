import { NextResponse } from "next/server";

import { isEncryptionConfigured, verifyOAuthState } from "@/lib/integrations/crypto";
import { exchangeGoogleCode, getGoogleConfig, GOOGLE_SCOPES } from "@/lib/integrations/google";
import { saveIntegration } from "@/lib/integrations/store";
import { getRouteUser } from "@/lib/supabase/route";
import { checkRateLimit } from "@/lib/rateLimit";
import { safeLog } from "@/lib/security/safeLog";

const settingsUrl = (request: Request, result: string) =>
  new URL(`/settings?integration=${result}#integrations`, request.url);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const { user, error } = await getRouteUser(request);
  if (error || !user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  const limited = await checkRateLimit(`google:callback:${user.id}`, { limit: 10, windowMs: 15 * 60 * 1000 });
  if (!limited.success) {
    return NextResponse.redirect(settingsUrl(request, "google_rate_limited"));
  }

  const config = getGoogleConfig();
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  if (searchParams.get("error") || !code) {
    return NextResponse.redirect(settingsUrl(request, "google_denied"));
  }
  if (!config || !isEncryptionConfigured() || !state || !verifyOAuthState(state, user.id)) {
    return NextResponse.redirect(settingsUrl(request, "google_failed"));
  }

  try {
    const credentials = await exchangeGoogleCode(config, code);
    await saveIntegration(user.id, "google", credentials, credentials.email, credentials.scopes);
    const hasGmail = credentials.scopes.includes(GOOGLE_SCOPES.gmail);
    const hasCalendar = credentials.scopes.includes(GOOGLE_SCOPES.calendar);
    if (!hasGmail || !hasCalendar) {
      return NextResponse.redirect(settingsUrl(request, "google_partial"));
    }
  } catch (callbackError) {
    safeLog.error("Google OAuth callback failed:", callbackError);
    return NextResponse.redirect(settingsUrl(request, "google_failed"));
  }

  return NextResponse.redirect(settingsUrl(request, "google_connected"));
}
