import type { Plan } from "~/features/operations/operations";
import { describe, expect, it } from "vitest";
import { operationToolOutput } from "~/features/mcp/server/tool-results";

const plan: Plan = {
  id: "11111111-1111-4111-8111-111111111111",
  operation: "server.create",
  subject: { type: "server", id: null, label: "web-1" },
  workspaceId: "22222222-2222-4222-8222-222222222222",
  summary: "Create server web-1",
  effects: ["Create server web-1 (CX23, fsn1)"],
  destructive: false,
  paid: true,
  sensitive: false,
  cost: {
    lines: [{ label: "Server CX23", monthlyCents: 499 }],
    monthlyCents: 499,
  },
  checks: { quota: { ok: true }, spendCap: { ok: true } },
  status: "pending",
  actor: {
    type: "mcp",
    userId: "u1",
    tokenId: "g1",
    scope: "write",
    spendCapCents: 0,
  },
  expiresAt: new Date("2026-10-29T12:15:00Z"),
  createdAt: new Date("2026-10-29T12:00:00Z"),
  executedAt: null,
  error: null,
  review: null,
  steps: null,
};

const BASE = "https://dokkr.test";

describe("operation tool output", () => {
  it("returns the result of an executed plan", () => {
    const output = operationToolOutput(
      {
        ok: true,
        plan,
        decision: { outcome: "auto" },
        execution: {
          ok: true,
          plan: { ...plan, status: "executed" },
          result: { serverId: 42 },
        },
      },
      BASE,
    );
    expect(output.isError).toBeUndefined();
    expect(output.text).toBe("Done: Create server web-1");
    expect(output.data).toMatchObject({
      status: "executed",
      result: { serverId: 42 },
      plan: { planId: plan.id, status: "executed" },
    });
  });

  it("returns the approval link, cost and next step when a person must approve", () => {
    const output = operationToolOutput(
      {
        ok: true,
        plan,
        decision: { outcome: "await_approval", reason: "Over the cap." },
      },
      BASE,
    );
    const url = `${BASE}/approvals/${plan.id}`;
    expect(output.isError).toBeUndefined();
    expect(output.text).toContain(url);
    expect(output.text).toContain("Create server web-1 (CX23, fsn1)");
    expect(output.text).toContain("€4.99/month");
    expect(output.text).toContain("get_plan_status");
    expect(output.data).toMatchObject({
      status: "awaiting_approval",
      approvalUrl: url,
      plan: { monthlyCents: 499, paid: true },
    });
  });

  it("returns the reason when the policy rejects the plan", () => {
    const output = operationToolOutput(
      {
        ok: true,
        plan: { ...plan, status: "rejected" },
        decision: { outcome: "reject", reason: "This token is read-only." },
      },
      BASE,
    );
    expect(output.isError).toBe(true);
    expect(output.text).toContain("This token is read-only.");
  });

  it("returns refusals and failed executions as errors", () => {
    expect(
      operationToolOutput(
        { ok: false, reason: "invalid_input", message: "name: Required" },
        BASE,
      ),
    ).toMatchObject({ isError: true, data: { reason: "invalid_input" } });
    expect(
      operationToolOutput(
        {
          ok: true,
          plan,
          decision: { outcome: "auto" },
          execution: { ok: false, reason: "failed", message: "Boom." },
        },
        BASE,
      ),
    ).toMatchObject({ isError: true, text: "The change failed: Boom." });
  });
});
