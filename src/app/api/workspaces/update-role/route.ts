import { NextResponse } from "next/server";
import { getRouteUser, requireMfaForWorkspaceRole, } from "@/lib/supabase/route";
import { getWorkspaceUserRole, } from "@/lib/supabase/workspaceAuth";
import { recordAuditEvent } from "@/lib/auditLog";
import { isUuid, readJsonObject } from "@/lib/requestValidation";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { safeLog } from "@/lib/security/safeLog";
const rolePattern = /^(owner|admin|member|viewer)$/i;
export async function POST(request: Request) {
    const { supabase, user, error, } = await getRouteUser(request);
    if (error || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const limited = await checkRateLimit(`workspace:role-update:${user.id}`, {
        limit: 30,
        windowMs: 10 * 60 * 1000,
    });
    if (!limited.success) return rateLimitResponse(limited);
    const body = await readJsonObject(request);
    if (!body) {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    const workspaceId = typeof body.workspace_id === "string"
        ? body.workspace_id.trim()
        : "";
    const userId = typeof body.user_id === "string"
        ? body.user_id.trim()
        : "";
    const role = typeof body.role === "string"
        ? body.role.trim().toLowerCase()
        : "";
    if (!isUuid(workspaceId) ||
        !isUuid(userId) ||
        !role) {
        return NextResponse.json({
            error: "workspace_id, user_id and role are required",
        }, { status: 400 });
    }
    if (!rolePattern.test(role)) {
        return NextResponse.json({
            error: "Invalid workspace role.",
        }, { status: 400 });
    }
    /*
    * Check the signed-in user's
    * current role.
     */
    const workspaceRole = await getWorkspaceUserRole(supabase, workspaceId, user.id);
    if (!workspaceRole.ok) {
        return NextResponse.json({ error: workspaceRole.message }, { status: workspaceRole.status });
    }
    /*
    * Only owners and admins may
    * change roles.
     */
    if (workspaceRole.role !== "owner" &&
        workspaceRole.role !== "admin") {
        return NextResponse.json({
            error: "Only workspace owners and admins can change member roles.",
        }, { status: 403 });
    }
    /*
    * Owner and admin actions require AAL2.
     */
    const authz = await requireMfaForWorkspaceRole(request, supabase, workspaceId, user.id);
    if (!authz.ok) {
        return NextResponse.json({ error: authz.message }, { status: authz.status });
    }
    /*
    * Load target member.
     */
    const { data: targetMember, error: targetError, } = await supabase
        .from("workspace_members")
        .select("role")
        .eq("workspace_id", workspaceId)
        .eq("user_id", userId)
        .maybeSingle();
    if (targetError) {
        safeLog.error("WORKSPACE ROLE TARGET LOOKUP ERROR:", targetError.message);
        return NextResponse.json({ error: "Could not load workspace member." }, { status: 500 });
    }
    if (!targetMember) {
        return NextResponse.json({
            error: "Workspace member not found.",
        }, { status: 404 });
    }
    /*
    * The owner role cannot be changed.
     */
    if (targetMember.role === "owner") {
        return NextResponse.json({
            error: "The workspace owner's role cannot be changed.",
        }, { status: 403 });
    }
    /*
    * Only the owner may assign or manage
    * administrator roles.
     */
    if (workspaceRole.role === "admin" &&
        (targetMember.role === "admin" ||
            role === "admin" ||
            role === "owner")) {
        return NextResponse.json({
            error: "Admins cannot manage admin roles.",
        }, { status: 403 });
    }
    /*
    * No one may create a second owner
    * through this API.
     */
    if (role === "owner") {
        return NextResponse.json({
            error: "The workspace owner role cannot be assigned.",
        }, { status: 403 });
    }
    /*
    * Update the role.
     */
    const { error: memberError, } = await supabase
        .from("workspace_members")
        .update({
        role,
    })
        .eq("workspace_id", workspaceId)
        .eq("user_id", userId);
    if (memberError) {
        safeLog.error("WORKSPACE ROLE UPDATE ERROR:", memberError.message);
        return NextResponse.json({ error: "Could not update workspace member." }, { status: 500 });
    }
    await recordAuditEvent({
        workspaceId,
        actorUserId: user.id,
        eventType: "member.role_changed",
        payload: { target_user_id: userId, from_role: targetMember.role, to_role: role },
    });
    return NextResponse.json({
        ok: true,
    });
}
