import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeAuditPayload } from "./auditPayload";
export { sanitizeAuditPayload } from "./auditPayload";

export type AuditEventType =
  | "member.role_changed"
  | "member.removed"
  | "invite.created"
  | "invite.revoked"
  | "invite.accepted"
  | "data.exported"
  | "automation.created"
  | "automation.updated"
  | "automation.deleted"
  | "integration.disconnected"
  | "plan.changed";

type AuditInput = {
  workspaceId: string;
  actorUserId: string | null;
  eventType: AuditEventType;
  payload?: Record<string, unknown>;
};

/*
 * Append-only security trail in audit_logs. Clients cannot update or delete
 * rows (no policies), so entries are written with the service role.
 * Never throws: a failed log write must not break the user action.
 */
export async function recordAuditEvent(input: AuditInput): Promise<boolean> {
  try {
    const { error } = await createAdminClient("audit-write").from("audit_logs").insert({
      workspace_id: input.workspaceId,
      actor_user_id: input.actorUserId,
      event_type: input.eventType,
      payload: sanitizeAuditPayload(input.payload),
    });
    if (error) {
      console.error("Audit log write failed:", error.message);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Audit log write failed:", error instanceof Error ? error.message : error);
    return false;
  }
}
