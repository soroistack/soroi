import type { RelayClaims } from "@soroi/mcp";
import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { authUser } from "~/platform/auth-tables";

// The person and agent behind one MCP call. Account checked the workspace membership.
export interface McpActor {
  userId: string;
  workspaceId: string;
  userName: string;
  clientName: string;
  canWrite: boolean;
}

export async function actorFromClaims(
  db: DbOrTx,
  claims: RelayClaims,
): Promise<McpActor | null> {
  const [row] = await db
    .select({ name: authUser.name, email: authUser.email })
    .from(authUser)
    .where(eq(authUser.id, claims.userId));
  if (!row) return null;
  return {
    userId: claims.userId,
    workspaceId: claims.workspaceId,
    userName: row.name ?? row.email,
    clientName: claims.clientName,
    canWrite: claims.access === "write",
  };
}
