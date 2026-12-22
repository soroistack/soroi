import type {
  Actor,
  ApprovalDecision,
  PlanChecks,
} from "~/features/operations/operations";
import { describe, expect, it } from "vitest";
import { decideApproval } from "~/features/operations/server/approval-policy";

const OK: PlanChecks = { quota: { ok: true }, spendCap: { ok: true } };
const QUOTA_BLOCKED: PlanChecks = {
  quota: { ok: false, reason: "Server quota reached." },
  spendCap: { ok: true },
};
const CAP_BLOCKED: PlanChecks = {
  quota: { ok: true },
  spendCap: { ok: false, reason: "Monthly spend cap reached." },
};

const user: Actor = { type: "user", userId: "u1" };
const system: Actor = { type: "system" };
const mcpRead: Actor = {
  type: "mcp",
  userId: "u1",
  tokenId: "t1",
  scope: "read",
  spendCapCents: 10_000,
};
const mcpWrite = (spendCapCents: number): Actor => ({
  type: "mcp",
  userId: "u1",
  tokenId: "t1",
  scope: "write",
  spendCapCents,
});

type Kind = "free" | "paid" | "destructive" | "paid+destructive";
type Outcome = ApprovalDecision["outcome"];

function plan(kind: Kind, monthlyCents = 0, checks = OK) {
  return {
    destructive: kind === "destructive" || kind === "paid+destructive",
    paid: kind === "paid" || kind === "paid+destructive",
    cost: { monthlyCents },
    checks,
  };
}

const cases: [string, Actor, ReturnType<typeof plan>, number, Outcome][] = [
  // UI user: a confirm dialog only for paid or destructive plans.
  ["user free", user, plan("free"), 0, "auto"],
  ["user paid", user, plan("paid", 500), 0, "confirm"],
  ["user destructive", user, plan("destructive"), 0, "confirm"],
  ["user paid+destructive", user, plan("paid+destructive", 500), 0, "confirm"],
  ["user quota blocked", user, plan("paid", 500, QUOTA_BLOCKED), 0, "reject"],
  ["user cap blocked", user, plan("free", 0, CAP_BLOCKED), 0, "reject"],

  // MCP read scope: every write is rejected.
  ["mcp read free", mcpRead, plan("free"), 0, "reject"],
  ["mcp read paid", mcpRead, plan("paid", 1), 0, "reject"],
  ["mcp read destructive", mcpRead, plan("destructive"), 0, "reject"],

  // MCP write scope: destructive always waits; paid is auto inside the remaining cap.
  ["mcp write free", mcpWrite(0), plan("free"), 0, "auto"],
  [
    "mcp write destructive",
    mcpWrite(1e6),
    plan("destructive"),
    0,
    "await_approval",
  ],
  [
    "mcp write paid+destructive within cap",
    mcpWrite(1e6),
    plan("paid+destructive", 100),
    0,
    "await_approval",
  ],
  ["mcp write paid within cap", mcpWrite(5000), plan("paid", 1000), 0, "auto"],
  [
    "mcp write paid exactly at cap",
    mcpWrite(5000),
    plan("paid", 1000),
    4000,
    "auto",
  ],
  [
    "mcp write paid over remaining cap",
    mcpWrite(5000),
    plan("paid", 1000),
    4001,
    "await_approval",
  ],
  [
    "mcp write paid over cap",
    mcpWrite(500),
    plan("paid", 1000),
    0,
    "await_approval",
  ],
  [
    "mcp write paid with zero cap",
    mcpWrite(0),
    plan("paid", 1),
    0,
    "await_approval",
  ],
  [
    "mcp write paid free of charge with zero cap",
    mcpWrite(0),
    plan("paid", 0),
    0,
    "await_approval",
  ],
  [
    "mcp write paid blocked",
    mcpWrite(1e6),
    plan("paid", 100, CAP_BLOCKED),
    0,
    "reject",
  ],

  // System: allowed unless a guard blocks.
  ["system paid+destructive", system, plan("paid+destructive", 1e6), 0, "auto"],
  ["system blocked", system, plan("paid", 100, QUOTA_BLOCKED), 0, "reject"],
];

describe("decideApproval", () => {
  it.each(cases)("%s", (_name, actor, planShape, spent, expected) => {
    expect(
      decideApproval({
        needsManager: false,
        actor,
        plan: planShape,
        autoApprovedThisMonthCents: spent,
      }).outcome,
    ).toBe(expected);
  });

  it("gives the guard's reason when a check blocks", () => {
    expect(
      decideApproval({
        needsManager: false,
        actor: user,
        plan: plan("paid", 100, QUOTA_BLOCKED),
        autoApprovedThisMonthCents: 0,
      }),
    ).toEqual({ outcome: "reject", reason: "Server quota reached." });
  });

  it("rejects a read-only token before it looks at the checks", () => {
    const decision = decideApproval({
      needsManager: false,
      actor: mcpRead,
      plan: plan("free", 0, QUOTA_BLOCKED),
      autoApprovedThisMonthCents: 0,
    });
    expect(decision.outcome === "reject" && decision.reason).toMatch(
      /read-only/,
    );
  });
});

describe("one-off charges and the MCP auto-approve cap", () => {
  const domain = (oneOffCents: number, monthlyCents = 0) => ({
    destructive: false,
    paid: true,
    cost: { monthlyCents, oneOffCents },
    checks: OK,
  });

  it("counts a domain's one-off price against the token's remaining cap", () => {
    expect(
      decideApproval({
        needsManager: false,
        actor: mcpWrite(2000),
        plan: domain(1386),
        autoApprovedThisMonthCents: 0,
      }).outcome,
    ).toBe("auto");
    expect(
      decideApproval({
        needsManager: false,
        actor: mcpWrite(2000),
        plan: domain(1386),
        autoApprovedThisMonthCents: 700,
      }).outcome,
    ).toBe("await_approval");
    expect(
      decideApproval({
        needsManager: false,
        actor: mcpWrite(2000),
        plan: domain(1386, 700),
        autoApprovedThisMonthCents: 0,
      }).outcome,
    ).toBe("await_approval");
  });

  it("asks the UI user to confirm", () => {
    expect(
      decideApproval({
        needsManager: false,
        actor: user,
        plan: domain(1386),
        autoApprovedThisMonthCents: 0,
      }).outcome,
    ).toBe("confirm");
  });
});

describe("a member who needs a manager", () => {
  const decide = (actor: Actor, checks = OK) =>
    decideApproval({
      actor,
      plan: plan("paid", 500, checks),
      autoApprovedThisMonthCents: 0,
      needsManager: true,
    }).outcome;

  it("waits for approval in the UI and over MCP", () => {
    expect(decide(user)).toBe("await_approval");
    expect(decide(mcpWrite(10_000))).toBe("await_approval");
  });

  it("is still refused when the plan is blocked or the agent only reads", () => {
    expect(decide(user, QUOTA_BLOCKED)).toBe("reject");
    expect(decide(mcpRead)).toBe("reject");
  });
});

describe("sensitive free plans", () => {
  const sensitive = { ...plan("free"), sensitive: "Needs a person." };
  const decide = (actor: Actor) =>
    decideApproval({
      needsManager: false,
      actor,
      plan: sensitive,
      autoApprovedThisMonthCents: 0,
    });

  it("wait for approval from MCP, whatever the cap", () => {
    for (const actor of [mcpWrite(0), mcpWrite(10_000)]) {
      expect(decide(actor)).toEqual({
        outcome: "await_approval",
        reason: "Needs a person.",
      });
    }
  });

  it("run at once for a signed-in person", () => {
    expect(decide(user)).toEqual({ outcome: "auto" });
  });
});
