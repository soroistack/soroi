import { describe, expect, it } from "vitest";
import { actorFromRelay } from "~/features/mcp/server/relay-actor";

describe("actorFromRelay", () => {
  it("uses the connection as the token ID, the agent's name as the label and no auto-approve cap", () => {
    expect(
      actorFromRelay({
        userId: "user-1",
        connectionId: "connection-1",
        access: "write",
        clientName: "Claude Code",
      }),
    ).toEqual({
      type: "mcp",
      userId: "user-1",
      tokenId: "connection-1",
      scope: "write",
      spendCapCents: 0,
      label: "Claude Code",
    });
  });
});
