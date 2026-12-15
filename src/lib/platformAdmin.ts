import type { User } from "@supabase/supabase-js";

type PlatformIdentity = Pick<User, "email" | "email_confirmed_at">;
type PlatformRoleConfig = {
  adminEmails?: string;
  supportEmails?: string;
};

const emailSet = (value: string | undefined) => new Set(
  (value || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean),
);

// Platform roles never imply workspace membership. An ambiguous assignment
// grants neither role, so an operator must resolve overlapping allowlists.
export function resolvePlatformRole(
  user: PlatformIdentity | null | undefined,
  config: PlatformRoleConfig = {
    adminEmails: process.env.CLOSEFLOW_ADMIN_EMAILS,
    supportEmails: process.env.CLOSEFLOW_SUPPORT_EMAILS,
  },
): "admin" | "support" | null {
  if (!user?.email || !user.email_confirmed_at) return null;
  const email = user.email.trim().toLowerCase();
  if (!email) return null;
  const admin = emailSet(config.adminEmails).has(email);
  const support = emailSet(config.supportEmails).has(email);
  if (admin === support) return null;
  return admin ? "admin" : "support";
}

export const isPlatformAdminUser = (user: PlatformIdentity | null | undefined) =>
  resolvePlatformRole(user) === "admin";

export const isPlatformSupportUser = (user: PlatformIdentity | null | undefined) =>
  resolvePlatformRole(user) === "support";
