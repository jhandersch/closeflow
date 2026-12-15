type PasswordAuth = {
  updateUser: (attributes: { password: string }) => Promise<{ error: unknown | null }>;
  signOut: (options: { scope: "global" }) => Promise<{ error: unknown | null }>;
};

export type PasswordChangeResult =
  | { status: "update-failed"; error: unknown }
  | { status: "revocation-failed" }
  | { status: "complete" };

export async function changePasswordAndRevokeSessions(
  auth: PasswordAuth,
  password: string,
): Promise<PasswordChangeResult> {
  try {
    const { error } = await auth.updateUser({ password });
    if (error) return { status: "update-failed", error };
  } catch (error) {
    return { status: "update-failed", error };
  }

  try {
    const { error } = await auth.signOut({ scope: "global" });
    if (error) return { status: "revocation-failed" };
  } catch {
    return { status: "revocation-failed" };
  }
  return { status: "complete" };
}
