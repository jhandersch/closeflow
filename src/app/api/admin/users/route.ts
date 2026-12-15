import { NextResponse } from "next/server";
import type { AccountAccessStatus } from "@/lib/accountAccess";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser, requireAal2 } from "@/lib/supabase/route";
import { isPlatformAdminUser } from "@/lib/platformAdmin";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";

export async function GET(request: Request) {
    const { supabase, user, error } = await getRouteUser(request);

    if (error || !user) {
        return NextResponse.json(
            { error: "Unauthorized" },
            { status: 401 }
        );
    }

    if (!isPlatformAdminUser(user)) {
        return NextResponse.json(
            { error: "Forbidden" },
            { status: 403 }
        );
    }
    const limited = await checkRateLimit(`admin:users:${user.id}`, { limit: 30, windowMs: 10 * 60 * 1000 });
    if (!limited.success) return rateLimitResponse(limited);

    const authz = await requireAal2(request, supabase);

    if (!authz.ok) {
        return NextResponse.json(
            { error: authz.message },
            { status: authz.status }
        );
    }

    try {
        const admin = createAdminClient("admin-users");

        const { data, error: usersError } =
            await admin.auth.admin.listUsers({
                page: 1,
                perPage: 100,
            });

        if (usersError) {
            console.error("ADMIN USER LIST ERROR:", usersError);

            return NextResponse.json(
                { error: "Could not load users" },
                { status: 500 }
            );
        }

        const ids = (data.users || []).map((user) => user.id);
        const suspensions = ids.length
            ? await admin.rpc("get_account_access_status", { p_users: ids })
            : { data: [], error: null };
        if (suspensions.error) return NextResponse.json({ error: "Could not load access status." }, { status: 503 });
        const statuses = (suspensions.data || []) as AccountAccessStatus[];
        const suspendedIds = new Set(statuses.filter(row => !row.resumed_at).map(row => row.user_id));
        const authPendingIds = new Set(statuses.filter(row => !row.resumed_at && !["managed", "external"].includes(row.auth_ban_state)).map(row => row.user_id));
        const integrations = suspendedIds.size
            ? await admin.rpc("list_integration_users", { p_users: [...suspendedIds] })
            : { data: [], error: null };
        if (integrations.error) return NextResponse.json({ error: "Could not load cleanup status." }, { status: 503 });
        const pendingIds = new Set(((integrations.data || []) as { user_id: string }[]).map(row => row.user_id));
        const users = (data.users || []).map((user) => ({
            id: user.id,
            email: user.email || null,
            created_at: user.created_at,
            last_sign_in_at: user.last_sign_in_at || null,
            email_confirmed_at: user.email_confirmed_at || null,
            banned_until: user.banned_until || null,
            user_metadata: {
                name: user.user_metadata?.name || null,
                username: user.user_metadata?.username || null,
                company_name: user.user_metadata?.company_name || null,
            },
            is_platform_admin: isPlatformAdminUser(user),
            is_suspended: suspendedIds.has(user.id),
            integration_cleanup_pending: pendingIds.has(user.id),
            auth_suspension_pending: authPendingIds.has(user.id),
        }));

        return NextResponse.json({
            users,
            total: users.length,
        });
    } catch (error) {
        console.error("ADMIN USERS ERROR:", error);

        return NextResponse.json(
            { error: "Could not load users" },
            { status: 500 }
        );
    }
}
