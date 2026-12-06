import { NextResponse } from "next/server";
import { getRouteUser, loadWorkspaceForUser } from "@/lib/supabase/route";
import { createFeedbackToken, verifyFeedbackToken } from "@/lib/feedbackToken";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { safeLog } from "@/lib/security/safeLog";

export async function POST(request: Request) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceRole) {
        return NextResponse.json({ error: "Feedback collection not configured" }, { status: 500 });
    }
    let body: {
        workspace_id?: unknown;
        feedback_token?: unknown;
        rating?: unknown;
        comment?: unknown;
        contact_email?: unknown;
        contact_name?: unknown;
    };
    try {
        const parsed: unknown = await request.json();
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
            return NextResponse.json({ error: "Invalid feedback payload" }, { status: 400 });
        }
        body = parsed;
    }
    catch {
        return NextResponse.json({ error: "Invalid feedback payload" }, { status: 400 });
    }
    const allowedFields = new Set([
        "workspace_id",
        "feedback_token",
        "rating",
        "comment",
        "contact_email",
        "contact_name",
    ]);
    if (
        Object.keys(body).some((field) => !allowedFields.has(field)) ||
        typeof body.workspace_id !== "string" ||
        typeof body.feedback_token !== "string" || body.feedback_token.length > 128 ||
        (body.comment !== undefined && typeof body.comment !== "string") ||
        (typeof body.comment === "string" && body.comment.length > 2000) ||
        (body.contact_email !== undefined && body.contact_email !== null && typeof body.contact_email !== "string") ||
        (typeof body.contact_email === "string" && body.contact_email.length > 254) ||
        (body.contact_name !== undefined && body.contact_name !== null && typeof body.contact_name !== "string") ||
        (typeof body.contact_name === "string" && body.contact_name.length > 120)
    ) {
        return NextResponse.json({ error: "Invalid feedback payload" }, { status: 400 });
    }
    const workspaceId = typeof body.workspace_id === "string" ? body.workspace_id.trim() : "";
    const feedbackToken = typeof body.feedback_token === "string" ? body.feedback_token : "";
    const rating = body.rating;
    const comment = typeof body.comment === "string" ? body.comment.trim() : "";
    const contactEmail = typeof body.contact_email === "string" ? body.contact_email.trim().toLowerCase() : null;
    const contactName = typeof body.contact_name === "string" ? body.contact_name.trim() : null;
    if (!workspaceId) {
        return NextResponse.json({ error: "workspace_id is required" }, { status: 400 });
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId)) {
        return NextResponse.json({ error: "Invalid workspace_id" }, { status: 400 });
    }
    if (!verifyFeedbackToken(workspaceId, feedbackToken, serviceRole)) {
        return NextResponse.json({ error: "Invalid feedback link" }, { status: 403 });
    }
    const limited = await checkRateLimit(`feedback:submit:${workspaceId}:${getClientIp(request)}`, { limit: 5, windowMs: 10 * 60 * 1000 });
    if (!limited.success) return rateLimitResponse(limited);
    if (typeof rating !== "number" || !Number.isFinite(rating) || rating < 1 || rating > 10) {
        return NextResponse.json({ error: "rating must be between 1 and 10" }, { status: 400 });
    }
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
        return NextResponse.json({ error: "contact_email must be a valid email address" }, { status: 400 });
    }
    const admin = createClient(url, serviceRole, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: insertError } = await admin.from("audit_logs").insert({
        workspace_id: workspaceId,
        actor_user_id: null,
        event_type: "feedback.submitted",
        payload: {
            rating,
            comment,
            contact_email: contactEmail,
            contact_name: contactName,
            submitted_at: new Date().toISOString(),
        },
    });
    if (insertError) {
        return NextResponse.json({ error: "Could not save feedback" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
}
// Authenticated GET — returns workspace feedback
export async function GET(request: Request) {
    const { supabase, user, error } = await getRouteUser(request);
    if (error || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const limited = await checkRateLimit(`feedback:read:${user.id}`, { limit: 60, windowMs: 10 * 60 * 1000 });
    if (!limited.success) return rateLimitResponse(limited);
    const { workspace } = await loadWorkspaceForUser(supabase, user.id);
    if (!workspace) {
        return NextResponse.json({ items: [] });
    }
    const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceRole) {
        return NextResponse.json({ error: "Feedback links are not configured" }, { status: 500 });
    }
    const { data, error: feedbackError } = await supabase
        .from("audit_logs")
        .select("id, payload, created_at")
        .eq("workspace_id", workspace.id)
        .eq("event_type", "feedback.submitted")
        .order("created_at", { ascending: false })
        .limit(100);
    if (feedbackError) {
        safeLog.error("FEEDBACK INBOX LOAD ERROR:", feedbackError);
        return NextResponse.json({ error: "Could not load feedback" }, { status: 500 });
    }
    return NextResponse.json({
        items: (data || []).map((row) => ({ id: row.id, ...(row.payload as object), submitted_at: row.created_at })),
        workspace_id: workspace.id,
        feedback_token: createFeedbackToken(workspace.id, serviceRole),
    });
}
