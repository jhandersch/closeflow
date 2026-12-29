export type CleanupProvider = "google" | "slack";

type CleanupDependencies = {
  list: () => Promise<{ provider: string }[]>;
  revokeGoogle: () => Promise<void>;
  finish: (provider: CleanupProvider) => Promise<void>;
};

// Retain the encrypted grant until the provider confirms revocation. A failed
// or unsupported provider remains pending and can be retried by an admin.
export async function cleanSuspendedIntegrations(deps: CleanupDependencies): Promise<"complete" | "pending"> {
  try {
    const integrations = await deps.list();
    let pending = false;
    for (const { provider } of integrations) {
      try {
        if (provider !== "google") {
          pending = true;
          continue;
        }
        await deps.revokeGoogle();
        await deps.finish(provider);
      } catch {
        pending = true;
      }
    }
    return pending ? "pending" : "complete";
  } catch {
    return "pending";
  }
}
