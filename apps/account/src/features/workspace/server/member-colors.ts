import { assignMemberColors } from "@soroi/suite";
import { pool } from "~/platform/db";

// @soroi/auth has no call for member colours, so they come from auth.members directly.
export async function memberColorRows(workspaceId: string) {
  const { rows } = await pool.query<{
    user_id: string;
    color: string | null;
    created_at: Date;
  }>(
    "select user_id, color, created_at from auth.members where workspace_id = $1",
    [workspaceId],
  );
  return rows.map((row) => ({
    userId: row.user_id,
    color: row.color,
    joinedAt: row.created_at,
  }));
}

// The colour others see for this person in the workspace: picked or automatic.
export async function memberColor(workspaceId: string, userId: string) {
  const rows = await memberColorRows(workspaceId);
  return assignMemberColors(workspaceId, rows).get(userId) ?? null;
}
