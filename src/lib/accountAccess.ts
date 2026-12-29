import type { SupabaseClient } from "@supabase/supabase-js";

export type AccountAccessStatus = {
  user_id: string;
  resumed_at: string | null;
  auth_ban_state: string;
  auth_banned_until: string | null;
};

// For trusted background work only. A lookup failure must stop processing.
export async function getSuspendedAccountIds(client: SupabaseClient, userIds: (string | null | undefined)[]) {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (!ids.length) return new Set<string>();
  const { data, error } = await client.rpc("get_account_access_status", { p_users: ids });
  if (error) throw new Error("Account access could not be verified.");
  return new Set(((data ?? []) as AccountAccessStatus[]).filter(row => !row.resumed_at).map(row => row.user_id));
}
