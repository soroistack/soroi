import { z } from "zod/v4";

export const WORKSPACE_STATUSES = ["active", "suspended"] as const;
export const WORKSPACE_ROLES = ["owner", "admin", "member"] as const;

export type WorkspaceStatus = (typeof WORKSPACE_STATUSES)[number];
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const workspaceNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(64, "Use at most 64 characters.");

export const renameWorkspaceSchema = z.object({ name: workspaceNameSchema });

export function canManageWorkspace(role: WorkspaceRole) {
  return role === "owner" || role === "admin";
}
