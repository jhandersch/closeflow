import { translateText } from "@/lib/i18n";
import { NextResponse } from "next/server";
import { getRouteUser, slugifyWorkspaceName, loadWorkspaceForUser, } from "@/lib/supabase/route";
import { readJsonObject } from "@/lib/requestValidation";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
type QuickStartMode = "lead" | "demo";

async function updateOnboardingMetadata(
    request: Request,
    supabase: Awaited<ReturnType<typeof getRouteUser>>["supabase"],
    workspaceId: string,
) {
    const data = { onboarding_completed: true, workspace_id: workspaceId };
    const authorization = request.headers.get("authorization");
    if (authorization?.startsWith("Bearer ")) {
        // A bearer-only client has no stored refresh session for auth.updateUser.
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
        if (!url || !key) throw new Error("Auth configuration unavailable.");
        const response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/user`, {
            method: "PUT",
            headers: { authorization, apikey: key, "content-type": "application/json" },
            body: JSON.stringify({ data }),
            signal: AbortSignal.timeout(10000),
            cache: "no-store",
        });
        if (!response.ok) throw new Error("Could not update onboarding metadata.");
        return;
    }
    const { error } = await supabase.auth.updateUser({ data });
    if (error) throw error;
}

export async function POST(request: Request) {
    const { supabase, user, error: userError } = await getRouteUser(request);
    if (userError || !user) {
        console.error("ONBOARDING AUTH ERROR:", userError);
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const limited = await checkRateLimit(`onboarding:write:${user.id}`, { limit: 10, windowMs: 60 * 60 * 1000 });
    if (!limited.success) return rateLimitResponse(limited);
    console.log("ONBOARDING USER:", user.id);
    try {
        const body = await readJsonObject(request);
        if (!body) {
            return NextResponse.json({ error: "Invalid request." }, { status: 400 });
        }
        const companyName = typeof body.companyName === "string"
            ? body.companyName.trim()
            : "";
        const industry = typeof body.industry === "string"
            ? body.industry.trim()
            : "";
        const teamSize = typeof body.teamSize === "string"
            ? body.teamSize.trim()
            : "";
        const quickStartMode: QuickStartMode = body.quickStartMode === "demo"
            ? "demo"
            : "lead";
        const leadName = typeof body.leadName === "string"
            ? body.leadName.trim()
            : "";
        const leadCompany = typeof body.leadCompany === "string"
            ? body.leadCompany.trim()
            : "";
        const leadValueRaw = typeof body.leadValue === "string"
            ? body.leadValue.trim()
            : "";
        const leadStatus = typeof body.leadStatus === "string"
            ? body.leadStatus.trim()
            : "new";
        if (companyName.length > 200 ||
            industry.length > 100 ||
            teamSize.length > 50 ||
            leadName.length > 200 ||
            leadCompany.length > 200 ||
            leadValueRaw.length > 30) {
            return NextResponse.json({ error: "Onboarding fields exceed the allowed length." }, { status: 400 });
        }
        if (!companyName) {
            return NextResponse.json({ error: "Company name required" }, { status: 400 });
        }
        if (quickStartMode === "lead") {
            if (!leadName || !leadCompany) {
                return NextResponse.json({
                    error: "Lead name and company are required",
                }, { status: 400 });
            }
            if (leadValueRaw && !Number.isFinite(Number(leadValueRaw))) {
                return NextResponse.json({
                    error: "Lead value must be a valid number",
                }, { status: 400 });
            }
        }
        // --------------------------------------------------
        // Workspace bereits vorhanden?
        // --------------------------------------------------
        const { workspace: existingWorkspace, } = await loadWorkspaceForUser(supabase, user.id);
        if (existingWorkspace?.id) {
            console.log("EXISTING WORKSPACE:", existingWorkspace.id);
            // A previous attempt may have failed after the workspace was created; finish onboarding on retry.
            if (user.user_metadata?.onboarding_completed !== true) {
                await updateOnboardingMetadata(request, supabase, existingWorkspace.id);
            }
            return NextResponse.json({
                ok: true,
                workspace_id: existingWorkspace.id,
                quick_start_mode: quickStartMode,
            });
        }
        const slug = slugifyWorkspaceName(companyName);
        // --------------------------------------------------
        // Create workspace.
        // --------------------------------------------------
        const { data: createdWorkspaces, error: workspaceError } = await supabase.rpc(
            "create_workspace_with_onboarding",
            {
                p_name: companyName,
                p_slug: slug,
                p_industry: industry || null,
                p_size: teamSize || null,
                p_mode: quickStartMode,
                p_lead_name: quickStartMode === "lead" ? leadName : null,
                p_lead_company: quickStartMode === "lead" ? leadCompany : null,
                p_lead_status: quickStartMode === "lead" ? leadStatus : null,
                p_lead_value: quickStartMode === "lead" ? Number(leadValueRaw || 0) : null,
            },
        );
        if (workspaceError) {
            console.error("ONBOARDING WORKSPACE ERROR:", workspaceError);
            if (workspaceError.code === "23514") {
                return NextResponse.json({ error: "Workspace limit reached." }, { status: 409 });
            }
            if (workspaceError.code === "22023") {
                return NextResponse.json({ error: "Workspace details are invalid." }, { status: 400 });
            }
            throw workspaceError;
        }
        const createdWorkspace = Array.isArray(createdWorkspaces)
            ? createdWorkspaces[0]
            : null;
        if (!createdWorkspace?.workspace_id) {
            throw new Error(translateText("Workspace creation returned no workspace"));
        }
        const workspace = {
            id: createdWorkspace.workspace_id,
            slug: createdWorkspace.slug,
        };
        console.log("WORKSPACE CREATED:", workspace.id);
        // --------------------------------------------------
        // Quick Start: Demo-Daten
        // --------------------------------------------------
        if (quickStartMode === "demo") {
            const authorization = request.headers.get("authorization") ??
                request.headers.get("Authorization");
            if (!authorization) {
                throw new Error(translateText("Authorization header missing for demo seed"));
            }
            const origin = new URL(request.url).origin;
            const demoResponse = await fetch(`${origin}/api/demo/seed`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: authorization,
                },
                body: JSON.stringify({
                    mode: "load",
                    language: body.language,
                }),
                cache: "no-store",
            });
            const demoResult = await demoResponse
                .json()
                .catch(() => null);
            if (!demoResponse.ok) {
                console.error("ONBOARDING DEMO ERROR:", demoResult);
                throw new Error(demoResult?.error ||
                    "Failed to load demo data");
            }
            console.log("DEMO DATA LOADED:", demoResult);
        }
        // --------------------------------------------------
        // Complete onboarding.
        // --------------------------------------------------
        await updateOnboardingMetadata(request, supabase, workspace.id);
        console.log("ONBOARDING COMPLETED:", workspace.id);
        return NextResponse.json({
            ok: true,
            workspace_id: workspace.id,
            quick_start_mode: quickStartMode,
        });
    }
    catch (err) {
        console.error("ONBOARDING FAILED:", err);
        return NextResponse.json({
            error: err instanceof Error
                ? err.message
                : "Onboarding failed",
        }, { status: 500 });
    }
}
