import { translateText } from "@/lib/i18n";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { resolveWorkspacePlan } from "@/lib/workspaceCapacity";
import type { Workspace, WorkspaceInvite, WorkspaceMember, WorkspaceRole, UserProfile, } from "@/types";
import { safeLog } from "@/lib/security/safeLog";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const getSupabasePublicKey = () => {
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    if (!key) {
        throw new Error(translateText("Missing Supabase public key."));
    }
    return key;
};
type RouteRequest = Request;
type RouteAuthzResult = {
    ok: true;
} | {
    ok: false;
    status: number;
    message: string;
};
export async function createRouteSupabase(request: RouteRequest) {
    const cookieSupabase = await createClient();
    const authorization = request.headers.get("authorization") ??
        request.headers.get("Authorization");
    const bearerToken = authorization?.startsWith("Bearer ")
        ? authorization.slice(7)
        : null;
    if (!bearerToken) {
        return cookieSupabase;
    }
    return createSupabaseClient(supabaseUrl, getSupabasePublicKey(), {
        global: {
            headers: {
                Authorization: `Bearer ${bearerToken}`
            }
        },
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    });
}
export async function getRouteUser(request: RouteRequest) {
    const supabase = await createRouteSupabase(request);
    const { data: { user }, error } = await supabase.auth.getUser();
    return {
        supabase,
        user,
        error
    };
}
const decodeJwtPayload = (token: string): Record<string, unknown> | null => {
    const parts = token.split(".");
    if (parts.length < 2) {
        return null;
    }
    try {
        const payload = parts[1]
            .replace(/-/g, "+")
            .replace(/_/g, "/");
        const padded = payload.padEnd(payload.length +
            ((4 - payload.length % 4) % 4), "=");
        return JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    }
    catch {
        return null;
    }
};
export async function getRequestAal(request: RouteRequest, supabase: Awaited<ReturnType<typeof createRouteSupabase>>): Promise<"aal1" | "aal2"> {
    const authorization = request.headers.get("authorization") ??
        request.headers.get("Authorization");
    const bearerToken = authorization?.startsWith("Bearer ")
        ? authorization.slice(7)
        : null;
    let token = bearerToken;
    if (!token) {
        const { data: { session } } = await supabase.auth.getSession();
        token =
            session?.access_token || null;
    }
    if (!token) {
        return "aal1";
    }
    const payload = decodeJwtPayload(token);
    if (payload?.aal !== "aal2") {
        return "aal1";
    }
    // Supabase access JWTs remain verifiable until exp after sign-out or MFA
    // recovery. Check the JWT's session_id against auth.sessions through a
    // narrowly scoped database function; any RPC failure denies AAL2.
    const { data: activeSession, error } = await supabase.rpc("has_active_aal2_session");
    return !error && activeSession === true
        ? "aal2"
        : "aal1";
}
export async function requireMfaForWorkspaceRole(request: RouteRequest, supabase: Awaited<ReturnType<typeof createRouteSupabase>>, workspaceId: string, userId: string, privilegedRoles: string[] = [
    "owner",
    "admin",
    "sales_manager"
]): Promise<RouteAuthzResult> {
    const { data: member, error } = await supabase
        .from("workspace_members")
        .select("role")
        .eq("workspace_id", workspaceId)
        .eq("user_id", userId)
        .maybeSingle();
    if (error || !member?.role) {
        return {
            ok: false,
            status: 403,
            message: "Forbidden"
        };
    }
    if (!privilegedRoles.includes(member.role)) {
        return {
            ok: true
        };
    }
    const aal = await getRequestAal(request, supabase);
    if (aal !== "aal2") {
        return {
            ok: false,
            status: 403,
            message: "Two-factor authentication required"
        };
    }
    return {
        ok: true
    };
}
export async function requireAal2(request: RouteRequest, supabase: Awaited<ReturnType<typeof createRouteSupabase>>): Promise<RouteAuthzResult> {
    const aal = await getRequestAal(request, supabase);
    if (aal !== "aal2") {
        return {
            ok: false,
            status: 403,
            message: "Two-factor authentication required"
        };
    }
    return {
        ok: true
    };
}
export const slugifyWorkspaceName = (value: string) => value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
export type WorkspacePayload = {
    workspace: Workspace;
    members: WorkspaceMember[];
    invites: WorkspaceInvite[];
    profile: UserProfile | null;
};
export const ACTIVE_WORKSPACE_COOKIE = "closeflow_active_workspace";

// Only a hint: the value is matched against the user's memberships before use.
async function readActiveWorkspaceCookie(): Promise<string | null> {
    try {
        const { cookies } = await import("next/headers");
        const store = await cookies();
        return store.get(ACTIVE_WORKSPACE_COOKIE)?.value ?? null;
    }
    catch {
        return null;
    }
}
export async function loadWorkspaceForUser(
    supabase: Awaited<
        ReturnType<typeof createRouteSupabase>
    >,
    userId: string,
    preferredWorkspaceId?: string | null,
) {
    const { data: memberships, error: membershipError } =
        await supabase
            .from("workspace_members")
            .select(
                "workspace_id, role, created_at",
            )
            .eq("user_id", userId)
            .order("created_at", {
                ascending: true,
            });

    if (membershipError) {
        safeLog.error(
            "WORKSPACE MEMBER ERROR:",
            membershipError,
        );

        return {
            error: membershipError,
            workspace: null,
        };
    }

    if (!memberships || memberships.length === 0) {
        safeLog.error(
            "NO WORKSPACE FOUND FOR:",
            userId,
        );

        return {
            error: null,
            workspace: null,
        };
    }

    const requestedWorkspaceId =
        preferredWorkspaceId ??
        (await readActiveWorkspaceCookie());

    const preferredMembership =
        requestedWorkspaceId
            ? memberships.find(
                  (membership) =>
                      membership.workspace_id ===
                      requestedWorkspaceId,
              )
            : null;

    const membership =
        preferredMembership || memberships[0];

    const { data: workspace, error: workspaceError } =
        await supabase
            .from("workspaces")
            .select(
                "id,name,owner_id,plan,created_at",
            )
            .eq(
                "id",
                membership.workspace_id,
            )
            .single();

    if (workspaceError) {
        safeLog.error(
            "WORKSPACE ERROR:",
            workspaceError,
        );

        return {
            error: workspaceError,
            workspace: null,
        };
    }

    return {
        error: null,
        workspace: workspace as Workspace,
        role: String(membership.role).toLowerCase(),
    };
}
export const READ_ONLY_ERROR = "Viewers have read-only access to this workspace.";
export function isReadOnlyRole(role: string | null | undefined) {
    return role === "viewer";
}
export async function denyReadOnlyWrite(request: RouteRequest): Promise<Response | null> {
    const { supabase, user } = await getRouteUser(request);
    if (!user) {
        return null;
    }
    const { role } = await loadWorkspaceForUser(supabase, user.id);
    if (isReadOnlyRole(role)) {
        return Response.json({ error: READ_ONLY_ERROR }, { status: 403 });
    }
    return null;
}
export async function getWorkspacePayload(
    supabase: Awaited<ReturnType<typeof createRouteSupabase>>,
    workspaceId: string,
): Promise<WorkspacePayload> {
    const [
        { data: workspace, error: workspaceError },
        { data: members, error: membersError },
        { data: invites, error: invitesError },
        { data: subscription, error: subscriptionError },
    ] = await Promise.all([
        supabase
            .from("workspaces")
            .select("*")
            .eq("id", workspaceId)
            .single(),

        supabase
            .from("workspace_members")
            .select("*")
            .eq("workspace_id", workspaceId),

        supabase
            .from("workspace_invites")
            .select("*")
            .eq("workspace_id", workspaceId),

        supabase
            .from("subscriptions")
            .select("plan,status,current_period_end")
            .eq("workspace_id", workspaceId)
            .maybeSingle(),
    ]);

    if (workspaceError) {
        throw workspaceError;
    }

    if (membersError) {
        throw membersError;
    }

    if (invitesError) {
        throw invitesError;
    }

    if (subscriptionError) {
        throw subscriptionError;
    }

    const memberIds = (members || []).map(
        (member) => member.user_id,
    );

    const { data: profiles } = await supabase
        .from("profiles")
        .select("*")
        .in(
            "id",
            memberIds.length
                ? memberIds
                : ["00000000-0000-0000-0000-000000000000"],
        );

    const profileMap = new Map(
        (profiles || []).map((profile) => [
            profile.id,
            profile as UserProfile,
        ]),
    );

    const resolvedPlan = resolveWorkspacePlan(
        typeof workspace.plan === "string" ? workspace.plan : "free",
        subscription,
    );

    return {
        workspace: {
            ...(workspace as Workspace),
            plan: resolvedPlan,
        },
        members: (members || []).map((member) => ({
            ...member,
            role: member.role as WorkspaceRole,
            profile:
                profileMap.get(member.user_id) || null,
        })),
        invites: invites || [],
        profile: null,
    };
}
