import { supabase } from "@/lib/supabase/client";

export type SessionSecurityEvent =
  | "auth.login.succeeded"
  | "auth.logout.requested";

export async function recordSessionSecurityEvent(
  eventType: SessionSecurityEvent,
): Promise<boolean> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) return false;

    const response = await fetch("/api/security/session-events", {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ eventType }),
    });
    return response.ok;
  } catch {
    // Security telemetry is best-effort and must not interrupt authentication.
    return false;
  }
}

type SignOutOptions = Parameters<typeof supabase.auth.signOut>[0];

export async function signOutWithAudit(options?: SignOutOptions) {
  await recordSessionSecurityEvent("auth.logout.requested");
  return options
    ? supabase.auth.signOut(options)
    : supabase.auth.signOut();
}
