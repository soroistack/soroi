import type { McpGrantRow } from "~/features/mcp/server/schema";
import type { Actor } from "~/features/operations/operations";

export type McpActor = Extract<Actor, { type: "mcp" }>;

export function actorFromGrant(
  grant: Pick<McpGrantRow, "id" | "userId" | "scope" | "spendCapCents">,
): McpActor {
  return {
    type: "mcp",
    userId: grant.userId,
    tokenId: grant.id,
    scope: grant.scope,
    spendCapCents: grant.spendCapCents,
  };
}
