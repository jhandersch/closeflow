import { createAdminClient } from "@/lib/supabase/admin";

export type AdminReadSecurityEvent =
  | "admin.users.viewed"
  | "admin.overview.viewed";

export async function recordAdminReadEvent(
  actorUserId: string,
  eventType: AdminReadSecurityEvent,
): Promise<boolean> {
  try {
    const { error } = await createAdminClient().from("security_events").insert({
      actor_user_id: actorUserId,
      event_type: eventType,
      details: {},
    });
    if (error) {
      console.error("ADMIN SECURITY EVENT WRITE ERROR");
      return false;
    }
    return true;
  } catch {
    console.error("ADMIN SECURITY EVENT WRITE ERROR");
    return false;
  }
}
