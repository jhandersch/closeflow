import { NextResponse } from "next/server";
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
        const admin = createAdminClient();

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
            ? await admin.from("account_access_suspensions").select("user_id, resumed_at, auth_ban_state").in("user_id", ids)
            : { data: [], error: null };
        if (suspensions.error) return NextResponse.json({ error: "Could not load access status." }, { status: 503 });
        const suspendedIds = new Set((suspensions.data || []).filter((row) => !row.resumed_at).map((row) => row.user_id));
        const authPendingIds = new Set((suspensions.data || []).filter(row => !row.resumed_at && !["managed", "external"].includes(row.auth_ban_state)).map(row => row.user_id));
        const integrations = suspendedIds.size
            ? await admin.from("user_integrations").select("user_id").in("user_id", [...suspendedIds])
            : { data: [], error: null };
        if (integrations.error) return NextResponse.json({ error: "Could not load cleanup status." }, { status: 503 });
        const pendingIds = new Set((integrations.data || []).map((row) => row.user_id));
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
