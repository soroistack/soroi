export const WORKSPACE_STATUSES = ["active", "suspended"] as const;
// The Soroi workspace roles (auth.members.role), highest first.
export const WORKSPACE_ROLES = ["owner", "admin", "member"] as const;

export type WorkspaceStatus = (typeof WORKSPACE_STATUSES)[number];
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

// Roles Deploy does not know count as the lowest role.
export function toWorkspaceRole(role: string): WorkspaceRole {
  return (WORKSPACE_ROLES as readonly string[]).includes(role)
    ? (role as WorkspaceRole)
    : "member";
}

export function canManageWorkspace(role: WorkspaceRole) {
  return role === "owner" || role === "admin";
}

// Why a request cannot act on a workspace. The UI shows a page for each.
export type WorkspaceRefusal = "no_workspace" | "not_member" | "not_enabled";
