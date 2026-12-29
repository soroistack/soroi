import type { Actor, StoredActor } from "~/features/operations/operations";
import { describe, expect, it } from "vitest";
import {
  describePlanActor,
  describeReview,
  formatPlanCost,
  groupPendingPlans,
  isAgentActor,
  splitForBatchApprove,
  withRunningPlans,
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
  actor: StoredActor,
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

  it("keeps a plan that still runs in its place after it left the waiting list", () => {
    const at = (id: string, minute: number) => ({
      id,
      createdAt: new Date(Date.UTC(2026, 11, 29, 12, minute)),
    });
    const running = [at("2", 2), at("1", 1)];
    expect(
      withRunningPlans([at("3", 3), at("1", 1)], running).map((p) => p.id),
    ).toEqual(["3", "2", "1"]);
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

// Plans of the removed in-app assistant stay in the table and must still render.
describe("old assistant plans", () => {
  const assistant: StoredActor = { type: "assistant", userId: "u1" };

  it("are named, marked as an agent and grouped apart from the person", () => {
    expect(describePlanActor(assistant, {})).toBe("Assistant");
    expect(isAgentActor(assistant)).toBe(true);
    const groups = groupPendingPlans([
      plan("1", "app.deploy", assistant),
      plan("2", "app.deploy", person),
    ]);
    expect(groups).toHaveLength(2);
  });
});

describe("describeReview", () => {
  it("says who decided and when, and names an unanswered plan expired", () => {
    const at = new Date("2026-12-24T18:02:00Z");
    expect(
      describeReview({
        review: { approved: true, at, userId: "u1" },
        reviewerName: "Kaarel",
      }),
    ).toEqual({
      label: "Approved",
      detail: "by Kaarel, 24 Dec 2026, 18:02 UTC",
    });
    expect(
      describeReview({
        review: { approved: false, at, userId: null },
        reviewerName: null,
      }),
    ).toEqual({
      label: "Rejected",
      detail: "automatically, 24 Dec 2026, 18:02 UTC",
    });
    expect(describeReview({ review: null, reviewerName: null }).label).toBe(
      "Expired",
    );
  });
});

describe("formatPlanCost", () => {
  it("never calls a price Soroi Deploy cannot quote free", () => {
    expect(formatPlanCost({ monthlyCents: 0 })).toBe("Free");
    expect(formatPlanCost({ monthlyCents: 0, billedSeparately: true })).toBe(
      "Billed separately",
    );
    expect(
      formatPlanCost({ monthlyCents: 500, billedSeparately: true }),
    ).toMatch(/\/month \+ billed separately$/);
  });
});
