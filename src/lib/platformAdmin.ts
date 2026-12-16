import type { User } from "@supabase/supabase-js";

type PlatformIdentity = Pick<User, "email" | "email_confirmed_at">;
type PlatformRoleConfig = { adminEmails?: string };

const emailSet = (value: string | undefined) => new Set(
  (value || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean),
);

// Support access is disabled. Platform administration never grants workspace
// membership. A future support workflow needs its own authorization design.
export function resolvePlatformRole(
  user: PlatformIdentity | null | undefined,
  config: PlatformRoleConfig = {
    adminEmails: process.env.CLOSEFLOW_ADMIN_EMAILS,
  },
): "admin" | null {
  if (!user?.email || !user.email_confirmed_at) return null;
  const email = user.email.trim().toLowerCase();
  if (!email) return null;
  return emailSet(config.adminEmails).has(email) ? "admin" : null;
}

export const isPlatformAdminUser = (user: PlatformIdentity | null | undefined) =>
  resolvePlatformRole(user) === "admin";
