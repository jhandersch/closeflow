import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getRouteUser, requireAal2 } from "@/lib/supabase/route";
import { revokeGoogleToken, type GoogleCredentials } from "@/lib/integrations/google";
import { loadIntegration } from "@/lib/integrations/store";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { safeLog } from "@/lib/security/safeLog";
import { readJsonObject } from "@/lib/requestValidation";
export async function POST(request: Request) {
    const { supabase, user, error } = await getRouteUser(request);
    if (error || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const limited = await checkRateLimit(`profile:delete:${user.id}`, {
        limit: 3,
        windowMs: 60 * 60 * 1000,
    });
    if (!limited.success) return rateLimitResponse(limited);
    const authz = await requireAal2(request, supabase);
    if (!authz.ok) {
        return NextResponse.json({ error: authz.message }, { status: authz.status });
    }
    const body = await readJsonObject(request);
    if (!body) {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    const confirmation = typeof body.confirmation === "string" ? body.confirmation.trim() : "";
    if (confirmation !== "DELETE") {
        return NextResponse.json({ error: "Confirmation text mismatch" }, { status: 400 });
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceRole) {
        return NextResponse.json({ error: "Deletion backend not configured" }, { status: 500 });
    }
    const admin = createClient(url, serviceRole, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
    // One transaction: hand shared-workspace rows to the owner, remove solo data, or refuse.
    const googleIntegration = await loadIntegration<GoogleCredentials>(user.id, "google").catch(() => null);
    if (googleIntegration && !(await revokeGoogleToken(googleIntegration.credentials.refreshToken))) {
        return NextResponse.json(
            { error: "Connected Google access could not be revoked. Account deletion was not completed; retry or revoke access in your Google account settings." },
            { status: 502 },
        );
    }
    const { data: cleanupStatus, error: cleanupError } = await admin.rpc("delete_account_data", {
        p_user_id: user.id,
    });
    if (cleanupError) {
        safeLog.error("ACCOUNT CLEANUP ERROR:", cleanupError);
        return NextResponse.json({ error: "Account cleanup failed" }, { status: 500 });
    }
    if (cleanupStatus === "owner_has_members") {
        return NextResponse.json({
            error: "You own a workspace with other members. Remove the members or delete the workspace first.",
        }, { status: 409 });
    }
    if (cleanupStatus !== "ok") {
        return NextResponse.json({ error: "Account cleanup failed" }, { status: 500 });
    }
    const { error: deleteUserError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteUserError) {
        safeLog.error("ACCOUNT DELETE ERROR:", deleteUserError);
        return NextResponse.json({ error: "Account deletion failed" }, { status: 500 });
    }
    return NextResponse.json({ success: true });
}
