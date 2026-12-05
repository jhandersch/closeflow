import { translateText } from "@/lib/i18n";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { slugifyWorkspaceName } from "@/lib/supabase/route";
import { readJsonObject } from "@/lib/requestValidation";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { recordAuditEvent } from "@/lib/auditLog";
type QuickStartMode = "lead" | "demo";
export async function POST(request: Request) {
    const supabase = await createClient();
    const { data: { user }, error: userError, } = await supabase.auth.getUser();
    if (userError || !user) {
        console.error("ONBOARDING AUTH ERROR:", userError);
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const limited = await checkRateLimit(`onboarding:write:${user.id}`, { limit: 10, windowMs: 60 * 60 * 1000 });
    if (!limited.success) return rateLimitResponse(limited);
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
            if (!new Set(["new", "contacted", "proposal", "won", "lost"]).has(leadStatus)) {
                return NextResponse.json({ error: "Lead status is invalid." }, { status: 400 });
            }
            if (leadValueRaw &&
                Number.isNaN(Number(leadValueRaw))) {
                return NextResponse.json({
                    error: "Lead value must be a valid number",
                }, { status: 400 });
            }
        }
        // --------------------------------------------------
        // Workspace bereits vorhanden?
        // --------------------------------------------------
        // AAL1 may read only the user's own membership, not the workspace row.
        // Use that self-scoped row to resume a partially completed onboarding.
        const { data: existingMembership, error: membershipError } = await supabase
            .from("workspace_members")
            .select("workspace_id")
            .eq("user_id", user.id)
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle();
        if (membershipError) {
            console.error("ONBOARDING MEMBERSHIP ERROR:", membershipError);
            return NextResponse.json({ error: "Could not verify workspace state." }, { status: 503 });
        }
        const existingWorkspaceId = existingMembership?.workspace_id;
        if (existingWorkspaceId) {
            // A previous attempt may have failed after the workspace was created; finish onboarding on retry.
            if (user.user_metadata?.onboarding_completed !== true) {
                const { error: retryMetadataError } = await supabase.auth.updateUser({
                    data: {
                        onboarding_completed: true,
                        workspace_id: existingWorkspaceId,
                    },
                });
                if (retryMetadataError) {
                    console.error("ONBOARDING METADATA RETRY ERROR:", retryMetadataError);
                    throw retryMetadataError;
                }
            }
            return NextResponse.json({
                ok: true,
                workspace_id: existingWorkspaceId,
                quick_start_mode: quickStartMode,
            });
        }
        const slug = slugifyWorkspaceName(companyName);
        // --------------------------------------------------
        // Create workspace.
        // --------------------------------------------------
        const { data: createdWorkspaces, error: workspaceError } = await supabase.rpc(
            "create_workspace_with_limit",
            {
                p_name: companyName,
                p_slug: slug,
                p_industry: industry || null,
                p_size: teamSize || null,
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
        await recordAuditEvent({
            workspaceId: workspace.id,
            actorUserId: user.id,
            eventType: "workspace.created",
            payload: { role: "owner" },
        });
        // --------------------------------------------------
        // Admin Client for privileged onboarding records.
        // --------------------------------------------------
        const admin = createAdminClient();
        // --------------------------------------------------
        // Profil
        // --------------------------------------------------
        const { error: profileError, } = await admin
            .from("profiles")
            .upsert({
            id: user.id,
            company_name: companyName,
        });
        if (profileError) {
            console.error("ONBOARDING PROFILE ERROR:", profileError);
            throw profileError;
        }
        // --------------------------------------------------
        // Quick Start: erster Lead
        // --------------------------------------------------
        if (quickStartMode === "lead") {
            const parsedLeadValue = leadValueRaw
                ? Number(leadValueRaw)
                : 0;
            const { error: leadError, } = await admin
                .from("leads")
                .insert({
                workspace_id: workspace.id,
                user_id: user.id,
                name: leadName,
                company: leadCompany,
                status: leadStatus,
                value: parsedLeadValue,
                notes: null,
                stage_changed_at: new Date().toISOString(),
                last_activity_at: new Date().toISOString(),
            });
            if (leadError) {
                console.error("ONBOARDING LEAD ERROR:", leadError);
                throw leadError;
            }
        }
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
        const { error: metadataError, } = await supabase.auth.updateUser({
            data: {
                onboarding_completed: true,
                workspace_id: workspace.id,
            },
        });
        if (metadataError) {
            console.error("ONBOARDING METADATA ERROR:", metadataError);
            throw metadataError;
        }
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
