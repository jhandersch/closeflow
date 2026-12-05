import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lead } from "@/types";
import { safeLog } from "@/lib/security/safeLog";

type WorkflowAction = {
  type?: string;
  payload?: Record<string, unknown>;
};

export const SUPPORTED_WORKFLOW_TRIGGERS = [
  "lead.created",
  "lead.stage.contacted",
  "lead.stage.proposal",
  "lead.stage.won",
  "lead.stage.lost",
] as const;

const LEAD_STATUSES = ["new", "contacted", "proposal", "won", "lost"];

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export const workflowEventForStatus = (status: string) =>
  `lead.stage.${status}`;

/*
 * Records an automation event as an activity. The notifications tab shows
 * these, and the user gets an email if they consented to email notifications.
 */
async function recordNotice(
  supabase: SupabaseClient,
  userId: string,
  workspaceId: string,
  lead: Lead,
  automationName: string,
  message: string
) {
  const { error } = await supabase.from("activities").insert({
    workspace_id: workspaceId,
    lead_id: lead.id ?? null,
    user_id: userId,
    type: "other",
    action: "automation_notice",
    title: `Automation: ${automationName}`.slice(0, 200),
    description: message,
    metadata: { automation: true },
  });
  if (error) throw error;

  const leadName = (lead as { name?: string }).name || "";
  // Loaded lazily so unit tests outside Next do not need the email/Supabase stack.
  const alerts = await import("./emailAlerts").catch(() => null);
  await alerts?.sendEmailAlert(userId, {
    title: `Automation: ${automationName}`,
    message: leadName ? `${message} (${leadName})` : message,
  });
}

async function runAction(
  supabase: SupabaseClient,
  userId: string,
  workspaceId: string,
  lead: Lead,
  automationName: string,
  action: WorkflowAction
) {
  const payload = action.payload || {};

  if (action.type === "task.create") {
    const title = text(payload.title, 200);
    if (!title) return "skipped";

    let lookup = supabase
      .from("tasks")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("title", title)
      .eq("completed", false);
    lookup = lead.id ? lookup.eq("lead_id", lead.id) : lookup.is("lead_id", null);
    const { data: existing, error: lookupError } = await lookup.limit(1);
    if (lookupError) throw lookupError;

    if (existing && existing.length > 0) return "skipped";

    const { error } = await supabase.from("tasks").insert({
      workspace_id: workspaceId,
      user_id: userId,
      lead_id: lead.id ?? null,
      title,
      priority: "medium",
      due_date: new Date(Date.now() + 86400000)
        .toISOString()
        .slice(0, 10),
      completed: false,
    });
    if (error) throw error;

    await recordNotice(supabase, userId, workspaceId, lead, automationName, `Task created: ${title}`);
    return "success";
  }

  if (action.type === "notify.user") {
    const message = text(payload.message, 500);
    if (!message) return "skipped";

    await recordNotice(supabase, userId, workspaceId, lead, automationName, message);
    return "success";
  }

  if (action.type === "lead.status.update") {
    const status = text(payload.status, 20).toLowerCase();
    if (!LEAD_STATUSES.includes(status) || !lead.id) return "skipped";

    // Direct update: no follow-up triggers fire, so automations cannot loop.
    const { data: updated, error } = await supabase
      .from("leads")
      .update({ status, stage_changed_at: new Date().toISOString() })
      .eq("id", lead.id)
      .eq("workspace_id", workspaceId)
      .neq("status", status)
      .is("deleted_at", null)
      .select("id");
    if (error) throw error;
    if (!updated || updated.length === 0) return "skipped";

    const previous = (lead as { status?: string }).status;
    const { error: timelineError } = await supabase.from("activities").insert({
      workspace_id: workspaceId,
      lead_id: lead.id,
      user_id: userId,
      type: "status_changed",
      action: `Status changed from ${previous ?? "unknown"} to ${status}`,
      title: `Status changed from ${previous ?? "unknown"} to ${status}`,
      description: `Lead moved from ${previous ?? "unknown"} to ${status} by automation "${automationName}"`.slice(0, 500),
      metadata: { previous_status: previous ?? null, next_status: status, trigger: "automation" },
    });
    if (timelineError) safeLog.error("Automation status activity failed:", timelineError.message);

    await recordNotice(
      supabase,
      userId,
      workspaceId,
      lead,
      automationName,
      `Status changed to ${status}`
    );
    return "success";
  }

  return "unsupported";
}

/*
 * Executes enabled, user-defined workflows for a lead event.
 * Each (automation, lead, event, lead.updated_at) is recorded once, so a
 * retry of the same request does not duplicate actions.
 */
export async function runWorkflowAutomations(
  supabase: SupabaseClient,
  userId: string,
  workspaceId: string,
  lead: Lead,
  event: string,
  opts: { dedupeKey?: string } = {}
) {
  const { data: automations, error } = await supabase
    .from("automations")
    .select("id, name, actions")
    .eq("workspace_id", workspaceId)
    .eq("trigger_event", event)
    .eq("enabled", true);

  if (error) throw error;

  const results: { automationId: string; status: string }[] = [];

  for (const automation of automations ?? []) {
    const dedupeKey =
      opts.dedupeKey ||
      `${event}:${lead.id}:${
        (lead as { updated_at?: string }).updated_at || "na"
      }`;

    const { error: claimError } = await supabase
      .from("automation_runs")
      .insert({
        workspace_id: workspaceId,
        automation_id: automation.id,
        status: "running",
        dedupe_key: dedupeKey,
        payload: { event, lead_id: lead.id },
      });

    if (claimError) {
      // 23505 = already executed for this event.
      if (claimError.code !== "23505") {
        throw claimError;
      }
      continue;
    }

    let status = "success";
    let failure: string | null = null;
    const actions: WorkflowAction[] = Array.isArray(automation.actions)
      ? automation.actions
      : [];

    for (const action of actions) {
      try {
        const outcome = await runAction(
          supabase,
          userId,
          workspaceId,
          lead,
          automation.name,
          action
        );
        if (outcome === "unsupported") status = "partial";
      } catch (actionError) {
        status = "failed";
        failure =
          actionError instanceof Error
            ? actionError.message
            : "Action failed";
        break;
      }
    }

    const { error: updateError } = await supabase
      .from("automation_runs")
      .update({
        status,
        payload: { event, lead_id: lead.id, error: failure },
      })
      .eq("automation_id", automation.id)
      .eq("dedupe_key", dedupeKey);
    if (updateError) throw updateError;

    results.push({ automationId: automation.id, status });
  }

  return results;
}
