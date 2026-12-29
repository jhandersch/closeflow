import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountAccessStatus } from "./accountAccess";

type State = "pending" | "applying" | "managed" | "external" | "clearing" | "cleared";
type Reason = "offboarding" | "security" | "correction";
const activeBan = (until?: string | null) => Boolean(until && Date.parse(until) > Date.now());
const sameBan = (a?: string | null, b?: string | null) => Boolean(a && b && Date.parse(a) === Date.parse(b));

async function readState(admin: SupabaseClient, target: string) {
  const { data, error } = await admin.rpc("get_account_access_status", { p_users: [target] }).maybeSingle();
  const status = data as AccountAccessStatus | null;
  if (error || !status?.auth_ban_state || status.resumed_at) throw new Error("Auth suspension state unavailable.");
  return { state: status.auth_ban_state as State, until: status.auth_banned_until };
}

async function transition(admin: SupabaseClient, target: string, actor: string, reason: Reason,
  expected: State, state: State, until: string | null = null) {
  const result = await admin.rpc("record_account_auth_ban_state", {
    p_target: target, p_actor: actor, p_expected: expected, p_state: state, p_until: until, p_reason: reason,
  });
  if (result.error || result.data !== true) throw new Error("Auth suspension state changed or is unavailable.");
}

async function readBan(admin: SupabaseClient, target: string) {
  const { data, error } = await admin.auth.admin.getUserById(target);
  if (error || !data.user) throw new Error("Auth account unavailable.");
  return data.user.banned_until ?? null;
}

// Claim the operation in the database before calling Auth. Ambiguous failures
// remain in progress for an operator to reconcile without overwriting another ban.
export async function suspendAccountAuth(admin: SupabaseClient, target: string, actor: string, reason: Reason) {
  try {
    let { state, until } = await readState(admin, target);
    if (state === "cleared") {
      await transition(admin, target, actor, reason, "cleared", "pending");
      state = "pending";
    }
    if (state === "managed" || state === "external") {
      const current = await readBan(admin, target);
      if (activeBan(current) && (state === "external" || sameBan(current, until))) return "complete" as const;
      if (state === "managed") {
        await transition(admin, target, actor, reason, "managed", "external");
      }
      await transition(admin, target, actor, reason, "external", "pending");
      state = "pending";
    }
    if (state !== "pending") return "pending" as const;
    await transition(admin, target, actor, reason, "pending", "applying");
    const current = await readBan(admin, target);
    if (activeBan(current)) {
      await transition(admin, target, actor, reason, "applying", "external");
      return "complete" as const;
    }
    const result = await admin.auth.admin.updateUserById(target, { ban_duration: "876000h" });
    const applied = result.data.user?.banned_until;
    if (result.error || !activeBan(applied)) return "pending" as const;
    await transition(admin, target, actor, reason, "applying", "managed", applied!);
    return "complete" as const;
  } catch {
    return "pending" as const;
  }
}

export async function prepareAccountAuthRestore(admin: SupabaseClient, target: string, actor: string) {
  try {
    const { state, until } = await readState(admin, target);
    if (state === "cleared") return !activeBan(await readBan(admin, target));
    if (state !== "managed" && state !== "external") return false;
    const current = await readBan(admin, target);
    if (!activeBan(current)) {
      await transition(admin, target, actor, "correction", state, "cleared");
      return true;
    }
    if (state === "external") return false;
    if (!sameBan(current, until)) {
      await transition(admin, target, actor, "correction", "managed", "external");
      return false;
    }
    await transition(admin, target, actor, "correction", "managed", "clearing", until);
    const latest = await readBan(admin, target);
    if (!sameBan(latest, until)) {
      await transition(admin, target, actor, "correction", "clearing", activeBan(latest) ? "external" : "cleared");
      return !activeBan(latest);
    }
    const result = await admin.auth.admin.updateUserById(target, { ban_duration: "none" });
    if (result.error || activeBan(result.data.user?.banned_until)) return false;
    await transition(admin, target, actor, "correction", "clearing", "cleared");
    return true;
  } catch {
    return false;
  }
}
