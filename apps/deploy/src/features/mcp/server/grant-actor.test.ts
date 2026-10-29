import { describe, expect, it } from "vitest";
import { actorFromGrant } from "~/features/mcp/server/grant-actor";

describe("actorFromGrant", () => {
  it("uses the grant ID as the token ID and carries scope and cap", () => {
    expect(
      actorFromGrant({
        id: "grant-1",
        userId: "user-1",
        scope: "write",
        spendCapCents: 2500,
      }),
    ).toEqual({
      type: "mcp",
      userId: "user-1",
      tokenId: "grant-1",
      scope: "write",
      spendCapCents: 2500,
    });
  });
});
