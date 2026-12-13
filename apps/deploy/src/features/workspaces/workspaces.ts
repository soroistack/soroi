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

// How strict approvals are in a workspace, least strict first. The owner picks one in Settings.
export const APPROVAL_LEVELS = ["off", "paid", "all", "all_2fa"] as const;
export type ApprovalLevel = (typeof APPROVAL_LEVELS)[number];
export const DEFAULT_APPROVAL_LEVEL: ApprovalLevel = "all";

export const APPROVAL_LEVEL_TEXT: Record<
  ApprovalLevel,
  { label: string; description: string }
> = {
  off: {
    label: "Off",
    description: "Agent changes run at once. Nothing waits for approval.",
  },
  paid: {
    label: "Paid only",
    description:
      "Only changes that cost money wait for approval. Free changes run at once, deletes too.",
  },
  all: {
    label: "All",
    description:
      "Paid, destructive and sensitive changes wait for approval. Being signed in is enough to approve.",
  },
  all_2fa: {
    label: "All + 2FA",
    description:
      "Like All, and every approval asks for your 2FA code in Soroi Account.",
  },
};

export function canSetApprovalLevel(role: WorkspaceRole) {
  return role === "owner";
}
