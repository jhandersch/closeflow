export const WORKSPACE_ROLES = [
  "owner", "admin", "sales_manager", "sales_rep", "member", "viewer",
] as const;
export type WorkspaceAccessRole = (typeof WORKSPACE_ROLES)[number];
export type WorkspaceCapability = "read" | "write" | "administer" | "own";

// These are upper bounds. Individual actions can require additional checks.
const capabilities: Record<WorkspaceAccessRole, readonly WorkspaceCapability[]> = {
  owner: ["read", "write", "administer", "own"],
  admin: ["read", "write", "administer"],
  sales_manager: ["read", "write"],
  sales_rep: ["read", "write"],
  member: ["read", "write"],
  viewer: ["read"],
};

export function isWorkspaceRole(value: unknown): value is WorkspaceAccessRole {
  return typeof value === "string" && Object.hasOwn(capabilities, value);
}

export function hasWorkspaceCapability(role: unknown, capability: WorkspaceCapability) {
  return isWorkspaceRole(role) && capabilities[role].includes(capability);
}
