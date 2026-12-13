import type { RelayClaims } from "@soroi/mcp";
import type { Actor } from "~/features/operations/operations";

export type McpActor = Extract<Actor, { type: "mcp" }>;

// The agent acts as the person, through the connection Account names. Paid plans wait for a
// person unless the approval level is "off": Account has no per-agent auto-approve cap yet.
export function actorFromRelay(
  claims: Pick<
    RelayClaims,
    "userId" | "connectionId" | "access" | "clientName"
  >,
): McpActor {
  return {
    type: "mcp",
    userId: claims.userId,
    tokenId: claims.connectionId,
    scope: claims.access,
    spendCapCents: 0,
    label: claims.clientName,
  };
}
