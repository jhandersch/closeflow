import type { SupabaseClient } from "@supabase/supabase-js";

// For trusted background work only. A lookup failure must stop processing.
export async function getSuspendedAccountIds(client: SupabaseClient, userIds: (string | null | undefined)[]) {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (!ids.length) return new Set<string>();
  const { data, error } = await client.from("account_access_suspensions")
    .select("user_id").in("user_id", ids).is("resumed_at", null);
  if (error) throw new Error("Account access could not be verified.");
  return new Set((data ?? []).map(row => row.user_id as string));
}
