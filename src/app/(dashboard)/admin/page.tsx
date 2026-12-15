"use client";
import { formatEuro, getIntlLocale, translateText  } from "@/lib/i18n";

import { readApiError } from "@/lib/apiError";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import { supabase } from "@/lib/supabase/client";
import { usePermissions } from "@/hooks/usePermissions";

type AdminOverview = {
    users: number;
    workspaces: number;
    leads: number;
    mrr: number;
    ai_requests: number;
    errors_24h: number;
    ai_cost_30d_usd: number;
    ai_tokens_30d: number;
};

type AdminUser = {
    id: string;
    email: string | null;
    created_at: string;
    last_sign_in_at: string | null;
    email_confirmed_at: string | null;
    banned_until: string | null;
    user_metadata: {
        name: string | null;
        username: string | null;
        company_name: string | null;
    };
    is_platform_admin: boolean;
    is_suspended: boolean;
    integration_cleanup_pending: boolean;
    auth_suspension_pending: boolean;
};

const DEFAULT_TIMEZONE = "Europe/Berlin";

export default function AdminPage() {
    const {
        loading: permissionsLoading,
        isPlatformAdmin,
    } = usePermissions();

    const [overview, setOverview] =
        useState<AdminOverview | null>(null);

    const [users, setUsers] =
        useState<AdminUser[]>([]);

    const [loading, setLoading] =
        useState(true);

    const [usersLoading, setUsersLoading] =
        useState(true);

    const [error, setError] =
        useState<string | null>(null);

    const [usersError, setUsersError] =
        useState<string | null>(null);
    const [accessChanging, setAccessChanging] = useState<string | null>(null);
    const [accessError, setAccessError] = useState<string | null>(null);

    async function changeAccess(user: AdminUser, retryCleanup = false) {
        const suspended = retryCleanup || !user.is_suspended;
        const confirmation = suspended
            ? translateText("Suspend this account for offboarding? CloseFlow access and new sign-ins will stop, and connected integrations will be revoked.")
            : translateText("Restore this account? A new sign-in will be required.");
        if (!window.confirm(confirmation)) return;
        setAccessChanging(user.id);
        setAccessError(null);
        try {
            const response = await fetch("/api/admin/account-access", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    user_id: user.id,
                    suspended,
                    reason: suspended ? "offboarding" : "correction",
                }),
            });
            if (!response.ok) throw new Error(await readApiError(response, translateText("Could not change account access.")));
            const result = await response.json() as { integration_cleanup: "complete" | "pending"; auth_suspension: "complete" | "pending" };
            const pending = result.integration_cleanup !== "complete";
            const authPending = result.auth_suspension !== "complete";
            setUsers(current => current.map(item => item.id === user.id ? { ...item, is_suspended: suspended, integration_cleanup_pending: pending, auth_suspension_pending: authPending } : item));
            if (pending || authPending) setAccessError(translateText("Access is suspended. Some offboarding steps need review."));
        } catch (error) {
            setAccessError(error instanceof Error ? error.message : translateText("Could not change account access."));
        } finally {
            setAccessChanging(null);
        }
    }

    const [timezone, setTimezone] =
        useState(DEFAULT_TIMEZONE);

    useEffect(() => {
        if (permissionsLoading || !isPlatformAdmin) {
            return;
        }

        const load = async () => {
            setLoading(true);
            setUsersLoading(true);
            setError(null);
            setUsersError(null);

            const {
                data: { user },
            } = await supabase.auth.getUser();

            if (user) {
                const savedTimezone =
                    typeof user.user_metadata?.timezone ===
                        "string" &&
                    user.user_metadata.timezone.trim()
                        ? user.user_metadata.timezone
                        : DEFAULT_TIMEZONE;

                try {
                    new Intl.DateTimeFormat(
                        getIntlLocale(),
                        {
                            timeZone: savedTimezone,
                        },
                    );

                    setTimezone(savedTimezone);
                } catch {
                    setTimezone(DEFAULT_TIMEZONE);
                }
            }

            const {
                data: { session },
            } = await supabase.auth.getSession();

            const headers: Record<string, string> = {};

            if (session?.access_token) {
                headers.Authorization =
                    `Bearer ${session.access_token}`;
            }

            const [
                overviewResponse,
                usersResponse,
            ] = await Promise.all([
                fetch("/api/admin/overview", {
                    headers,
                    credentials: "include",
                }),
                fetch("/api/admin/users", {
                    headers,
                    credentials: "include",
                }),
            ]);

            if (!overviewResponse.ok) {
                const message = await readApiError(
                    overviewResponse,
                    "Could not load admin overview",
                );

                setError(message);
            } else {
                setOverview(
                    (await overviewResponse.json()) as AdminOverview,
                );
            }

            setLoading(false);

            if (!usersResponse.ok) {
                const message = await readApiError(
                    usersResponse,
                    "Could not load users",
                );

                setUsersError(message);
            } else {
                const data =
                    (await usersResponse.json()) as {
                        users: AdminUser[];
                    };

                setUsers(data.users || []);
            }

            setUsersLoading(false);
        };

        void load();
    }, [permissionsLoading, isPlatformAdmin]);

    if (!permissionsLoading && !isPlatformAdmin) {
        return (
            <AuthGuard>
                <section className="mx-auto max-w-6xl rounded-2xl border border-border-subtle bg-surface-1 p-8">
                    <p className="text-sm uppercase tracking-[0.24em] text-cyan-400">
                        {translateText("Admin")}</p>

                    <h1 className="mt-2 text-3xl font-bold text-foreground">
                        {translateText("Access restricted")}</h1>

                    <p className="mt-3 max-w-2xl text-sm text-foreground/60">
                        {translateText("Only platform administrators can access this page.")}</p>

                    <Link href="/" className="cf-btn-primary mt-6">
                        {translateText("Back to dashboard")}</Link>
                </section>
            </AuthGuard>
        );
    }

    return (
        <AuthGuard>
            <div className="mx-auto max-w-6xl space-y-8">
                <div>
                    <p className="text-sm uppercase tracking-[0.24em] text-cyan-400">
                        {translateText("Admin")}</p>

                    <h1 className="mt-2 text-3xl font-bold text-foreground">
                        {translateText("Manage platform users and workspaces")}</h1>

                    <p className="mt-2 text-sm text-foreground/65">
                        {translateText("Monitor global usage, growth, users and AI demand across all workspaces.")}</p>
                </div>

                {loading ? (
                    <p className="text-sm text-foreground/60">
                        {translateText("Loading admin metrics...")}</p>
                ) : null}

                {error ? (
                    <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                        {/2fa|two-factor|zwei-faktor/i.test(error) ? (
                            <p>
                                {translateText("Enable 2FA first in")}{" "}
                                <Link
                                    href="/settings#security"
                                    className="text-cyan-200 underline"
                                >
                                    {translateText("Settings -> Security")}</Link>
                                .
                            </p>
                        ) : (
                            <p>{error}</p>
                        )}
                    </div>
                ) : null}

                {overview ? (
                    <div className="grid gap-4 md:grid-cols-4 xl:grid-cols-8">
                        <Stat
                            label="Users"
                            value={String(
                                overview.users,
                            )}
                        />

                        <Stat
                            label="Workspaces"
                            value={String(
                                overview.workspaces,
                            )}
                        />

                        <Stat
                            label="Leads"
                            value={String(
                                overview.leads,
                            )}
                        />

                        <Stat
                            label="MRR"
                            value={formatEuro(Number(overview.mrr))}
                        />

                        <Stat
                            label="AI Requests"
                            value={String(
                                overview.ai_requests,
                            )}
                        />

                        <Stat
                            label="Errors (24h)"
                            value={String(
                                overview.errors_24h,
                            )}
                        />

                        <Stat
                            label="AI Cost (30d)"
                            value={`$${overview.ai_cost_30d_usd.toFixed(2)}`}
                        />

                        <Stat
                            label="AI Tokens (30d)"
                            value={String(
                                overview.ai_tokens_30d,
                            )}
                        />
                    </div>
                ) : null}

                <section className="rounded-2xl border border-border-subtle bg-surface-1 p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="text-xs uppercase tracking-[0.18em] text-cyan-400">
                                {translateText("User Management")}</p>

                            <h2 className="mt-1 text-xl font-semibold text-foreground">
                                {translateText("Registered Users")}</h2>

                            <p className="mt-1 text-sm text-foreground/60">
                                {translateText("Platform-wide user accounts and authentication status.")}</p>
                        </div>

                        {!usersLoading ? (
                            <span className="text-sm text-foreground/50">
                                {users.length} {translateText("users")}</span>
                        ) : null}
                    </div>

                    {usersLoading ? (
                        <p className="mt-6 text-sm text-foreground/60">
                            {translateText("Loading users...")}</p>
                    ) : null}

                    {usersError ? (
                        <div className="mt-6 rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                            {usersError}
                        </div>
                    ) : null}
                    {accessError ? (
                        <p role="alert" className="mt-4 text-sm text-rose-300">{accessError}</p>
                    ) : null}

                    {!usersLoading &&
                    !usersError ? (
                        <div className="mt-6 overflow-x-auto">
                            <table className="w-full min-w-[850px] text-left text-sm">
                                <thead>
                                    <tr className="border-b border-border-subtle text-xs uppercase tracking-[0.14em] text-foreground/45">
                                        <th className="px-3 py-3 font-medium">
                                            {translateText("User")}</th>

                                        <th className="px-3 py-3 font-medium">
                                            {translateText("Company")}</th>

                                        <th className="px-3 py-3 font-medium">
                                            {translateText("Created")}</th>

                                        <th className="px-3 py-3 font-medium">
                                            {translateText("Last Sign In")}</th>

                                        <th className="px-3 py-3 font-medium">
                                            {translateText("Email")}</th>

                                        <th className="px-3 py-3 font-medium">
                                            {translateText("Role")}</th>
                                        <th className="px-3 py-3 font-medium">{translateText("Account access")}</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {users.map((user) => (
                                        <tr
                                            key={user.id}
                                            className="border-b border-border-subtle/60 last:border-0"
                                        >
                                            <td className="px-3 py-4">
                                                <div>
                                                    <p className="font-medium text-foreground">
                                                        {user.user_metadata
                                                            .name ||
                                                            user.user_metadata
                                                                .username ||
                                                            translateText("Unnamed user")}
                                                    </p>

                                                    <p className="mt-1 text-xs text-foreground/45">
                                                        {user.email ||
                                                            translateText("No email")}
                                                    </p>
                                                </div>
                                            </td>

                                            <td className="px-3 py-4 text-foreground/65">
                                                {user.user_metadata
                                                    .company_name ||
                                                    "—"}
                                            </td>

                                            <td className="px-3 py-4 text-foreground/65">
                                                {formatDate(
                                                    user.created_at,
                                                    timezone,
                                                )}
                                            </td>

                                            <td className="px-3 py-4 text-foreground/65">
                                                {user.last_sign_in_at
                                                    ? formatDate(
                                                          user.last_sign_in_at,
                                                          timezone,
                                                      )
                                                    : translateText("Never")}
                                            </td>

                                            <td className="px-3 py-4">
                                                {user.email_confirmed_at ? (
                                                    <StatusBadge type="success">
                                                        {translateText("Confirmed")}</StatusBadge>
                                                ) : (
                                                    <StatusBadge type="warning">
                                                        {translateText("Unconfirmed")}</StatusBadge>
                                                )}
                                            </td>

                                            <td className="px-3 py-4">
                                                {user.is_platform_admin ? (
                                                    <StatusBadge type="admin">
                                                        {translateText("Platform Admin")}</StatusBadge>
                                                ) : (
                                                    <StatusBadge type="neutral">
                                                        {translateText("User")}</StatusBadge>
                                                )}
                                            </td>
                                            <td className="px-3 py-4">
                                                {user.is_suspended && <p className="mb-1 text-amber-400">{translateText("Access suspended")}</p>}
                                                {(user.integration_cleanup_pending || user.auth_suspension_pending) && (
                                                    <button type="button" className="mb-1 block text-amber-400 underline"
                                                        disabled={accessChanging !== null} onClick={() => void changeAccess(user, true)}>
                                                        {translateText("Retry offboarding steps")}
                                                    </button>
                                                )}
                                                {!user.is_platform_admin && (
                                                    <button type="button" className="text-cyan-400 underline"
                                                        disabled={accessChanging !== null || user.integration_cleanup_pending || user.auth_suspension_pending}
                                                        onClick={() => void changeAccess(user)}>
                                                        {translateText(user.is_suspended ? "Restore access" : "Suspend access for offboarding")}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {users.length === 0 ? (
                                <p className="py-8 text-center text-sm text-foreground/50">
                                    {translateText("No users found.")}</p>
                            ) : null}
                        </div>
                    ) : null}
                </section>

                <div className="rounded-2xl border border-border-subtle bg-surface-1 p-5 text-sm text-foreground/75">
                    {translateText("Detailed workspace error log is available at")}{" "}
                    <Link
                        href="/settings/monitoring"
                        className="text-cyan-300 underline"
                    >
                        {translateText("/settings/monitoring")}</Link>
                    .
                </div>
            </div>
        </AuthGuard>
    );
}

function Stat({
    label,
    value,
}: {
    label: string;
    value: string;
}) {
    return (
        <div className="rounded-2xl border border-border-subtle bg-surface-1 p-5">
            <p className="text-xs text-foreground/60">
                {translateText(label)}
            </p>

            <p className="mt-2 text-2xl font-semibold text-foreground">
                {value}
            </p>
        </div>
    );
}

function StatusBadge({
    children,
    type,
}: {
    children: React.ReactNode;
    type:
        | "success"
        | "warning"
        | "admin"
        | "neutral";
}) {
    const classes = {
        success:
            "border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
        warning:
            "border-amber-500/20 bg-amber-500/10 text-amber-300",
        admin:
            "border-cyan-500/20 bg-cyan-500/10 text-cyan-300",
        neutral:
            "border-border-subtle bg-surface-2 text-foreground/60",
    };

    return (
        <span
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs ${classes[type]}`}
        >
            {children}
        </span>
    );
}

function formatDate(
    value: string,
    timeZone: string,
) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    return new Intl.DateTimeFormat(getIntlLocale(), {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone,
    }).format(date);
}
