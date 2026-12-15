import { NextResponse } from "next/server";

import { isEncryptionConfigured, verifyOAuthState } from "@/lib/integrations/crypto";
import { exchangeGoogleCode, getGoogleConfig, GOOGLE_SCOPES, revokeGoogleToken } from "@/lib/integrations/google";
import { saveIntegration } from "@/lib/integrations/store";
import { getRouteUser } from "@/lib/supabase/route";
import { checkRateLimit } from "@/lib/rateLimit";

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
    try {
      await saveIntegration(user.id, "google", credentials, credentials.email, credentials.scopes);
    } catch (saveError) {
      await revokeGoogleToken(credentials.refreshToken).catch(() => {
        console.error("Google revocation after failed integration storage was not confirmed.");
      });
      throw saveError;
    }
    const hasGmail = credentials.scopes.includes(GOOGLE_SCOPES.gmail);
    const hasCalendar = credentials.scopes.includes(GOOGLE_SCOPES.calendar);
    if (!hasGmail || !hasCalendar) {
      return NextResponse.redirect(settingsUrl(request, "google_partial"));
    }
  } catch (callbackError) {
    console.error("Google OAuth callback failed:", callbackError);
    return NextResponse.redirect(settingsUrl(request, "google_failed"));
  }

  return NextResponse.redirect(settingsUrl(request, "google_connected"));
}
