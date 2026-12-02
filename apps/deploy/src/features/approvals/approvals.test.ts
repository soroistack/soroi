import type { Actor } from "~/features/operations/operations";
import { describe, expect, it } from "vitest";
import {
  describePlanActor,
  groupPendingPlans,
  splitForBatchApprove,
} from "~/features/approvals/approvals";

const agent: Actor = {
  type: "mcp",
  userId: "u1",
  tokenId: "grant-1",
  scope: "write",
  spendCapCents: 0,
};
const otherAgent: Actor = { ...agent, tokenId: "grant-2" };
const person: Actor = { type: "user", userId: "u1" };

function plan(
  id: string,
  operation: string,
  actor: Actor,
  destructive = false,
) {
  return { id, operation, actor, destructive };
}

describe("batch approvals", () => {
  it("groups plans by actor and operation in list order", () => {
    const groups = groupPendingPlans([
      plan("1", "app.deploy", agent),
      plan("2", "app.delete", agent),
      plan("3", "app.deploy", agent),
      plan("4", "app.deploy", otherAgent),
      plan("5", "app.deploy", person),
      plan("6", "app.deploy", agent),
    ]);
    expect(groups.map((group) => group.plans.map((p) => p.id))).toEqual([
      ["1", "3", "6"],
      ["2"],
      ["4"],
      ["5"],
    ]);
  });

  it("leaves destructive plans out of a batch approve", () => {
    const { approvable, destructive } = splitForBatchApprove([
      plan("1", "app.deploy", agent),
      plan("2", "app.delete", agent, true),
    ]);
    expect(approvable.map((p) => p.id)).toEqual(["1"]);
    expect(destructive.map((p) => p.id)).toEqual(["2"]);
  });
});

describe("describePlanActor", () => {
  it("names the agent from the actor, else from the old grant names", () => {
    expect(describePlanActor({ ...agent, label: "Claude Code" }, {})).toBe(
      "Claude Code via MCP",
    );
    expect(describePlanActor(agent, { "grant-1": "Cursor" })).toBe(
      "Cursor via MCP",
    );
    expect(describePlanActor(otherAgent, {})).toBe("An agent via MCP");
  });
});
