import { NextResponse } from "next/server";
import { denyReadOnlyWrite, getRouteUser, loadWorkspaceForUser } from "@/lib/supabase/route";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { safeLog } from "@/lib/security/safeLog";

export async function DELETE(request: Request) {
  const denied = await denyReadOnlyWrite(request);
  if (denied) return denied;
  try {
    const { supabase, user, error: authError } = await getRouteUser(request);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }
    const limited = await checkRateLimit(`leads:trash-empty:${user.id}`, { limit: 5, windowMs: 60 * 60 * 1000 });
    if (!limited.success) return rateLimitResponse(limited);

    const { workspace } = await loadWorkspaceForUser(
      supabase,
      user.id
    );

    if (!workspace?.id) {
      return NextResponse.json(
        { error: "Workspace required" },
        { status: 403 }
      );
    }

    const { data: deletedLeads, error: leadsError } = await supabase
      .from("leads")
      .delete()
      .eq("workspace_id", workspace.id)
      .not("deleted_at", "is", null)
      .select("id");

    if (leadsError) {
      safeLog.error("EMPTY TRASH LEADS ERROR:", leadsError);

      return NextResponse.json(
        { error: "Could not empty lead trash." },
        { status: 500 }
      );
    }

    const { data: deletedTasks, error: tasksError } = await supabase
      .from("tasks")
      .delete()
      .eq("workspace_id", workspace.id)
      .not("deleted_at", "is", null)
      .select("id");

    if (tasksError) {
      safeLog.error("EMPTY TRASH TASKS ERROR:", tasksError);

      return NextResponse.json(
        { error: "Could not empty task trash." },
        { status: 500 }
      );
    }

    const { data: deletedCalendarEvents, error: calendarEventsError } = await supabase
      .from("calendar_events")
      .delete()
      .eq("workspace_id", workspace.id)
      .eq("user_id", user.id)
      .not("deleted_at", "is", null)
      .select("id");

    if (calendarEventsError) {
      safeLog.error("EMPTY TRASH CALENDAR EVENTS ERROR:", calendarEventsError);
      return NextResponse.json(
        { error: "Could not empty calendar-event trash." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      deletedLeads: deletedLeads?.length ?? 0,
      deletedTasks: deletedTasks?.length ?? 0,
      deletedCalendarEvents: deletedCalendarEvents?.length ?? 0,
    });
  } catch (error) {
    safeLog.error("EMPTY TRASH CRASH:", error);

    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
