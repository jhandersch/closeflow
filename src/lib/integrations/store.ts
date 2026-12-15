import { createAdminClient } from "../supabase/admin";
import { getSuspendedAccountIds } from "../accountAccess";
import { decryptJson, encryptJson, isEncryptionConfigured } from "./crypto";
import {
  getGoogleAccessToken,
  getGoogleConfig,
  type GoogleCredentials,
} from "./google";

export type IntegrationProvider = "google" | "slack";
type IntegrationStatus = { provider: IntegrationProvider; account_label: string | null; scopes: string[] };

export async function saveIntegration(
  userId: string,
  provider: IntegrationProvider,
  credentials: unknown,
  accountLabel: string | null,
  scopes: string[] = [],
) {
  const { error } = await createAdminClient("integrations")
    .rpc("save_user_integration", {
      p_user: userId, p_provider: provider, p_credentials: encryptJson(credentials),
      p_label: accountLabel, p_scopes: scopes,
    });
  if (error) throw new Error(error.message);
}

export async function loadIntegration<T>(userId: string, provider: IntegrationProvider, forRevocation = false) {
  const { data, error } = await createAdminClient("integrations")
    .rpc("read_user_integration", { p_user: userId, p_provider: provider, p_for_revocation: forRevocation })
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as Omit<IntegrationStatus, "provider"> & { encrypted_credentials: string };
  return {
    credentials: decryptJson<T>(row.encrypted_credentials),
    accountLabel: row.account_label,
    scopes: row.scopes ?? [],
  };
}

export async function loadIntegrationStatus(userId: string) {
  const { data, error } = await createAdminClient("integrations")
    .rpc("list_user_integrations", { p_user: userId });
  if (error) throw new Error(error.message);
  return (data ?? []) as IntegrationStatus[];
}

export async function deleteIntegration(userId: string, provider: IntegrationProvider) {
  const { error } = await createAdminClient("integrations")
    .rpc("delete_user_integration", { p_user: userId, p_provider: provider });
  if (error) throw new Error(error.message);
}

/** Returns a usable Google access token if the user granted the scope, otherwise null. */
export async function getGoogleAccessForUser(userId: string, scope: string) {
  const config = getGoogleConfig();
  if (!config || !isEncryptionConfigured()) return null;
  if ((await getSuspendedAccountIds(createAdminClient("account-status"), [userId])).has(userId)) return null;
  const integration = await loadIntegration<GoogleCredentials>(userId, "google");
  if (!integration || !integration.credentials.scopes.includes(scope)) return null;
  return getGoogleAccessToken(integration.credentials, config);
}
