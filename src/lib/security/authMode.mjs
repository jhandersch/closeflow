/**
 * UI routing for the Argon2id identity-provider cutover.
 * This is a presentation guard only. Production Auth must also disable
 * password/email providers before this flag may be enabled.
 */
export function isArgon2idAuthEnabled(value) {
  return value === "true";
}

export function getEnabledOAuthProviders(argon2idAuthEnabled) {
  return argon2idAuthEnabled ? ["keycloak"] : ["google", "azure"];
}

export function canUseManagedPasswordAuth(argon2idAuthEnabled) {
  return !argon2idAuthEnabled;
}
