import type { McpToolOutput } from "~/features/mcp/server/define-mcp-tool";
import type { Plan } from "~/features/operations/operations";
import type { runOperation } from "~/features/operations/server/service";
import { approvalPath, formatPlanCost } from "~/features/approvals/approvals";
import { formatCents } from "~/features/billing/format-money";

export type RunOutcome = Awaited<ReturnType<typeof runOperation>>;

// The plan fields an agent needs. Leaves out the actor and internal checks.
export function planForAgent(plan: Plan) {
  return {
    planId: plan.id,
    operation: plan.operation,
    status: plan.status,
    summary: plan.summary,
    effects: plan.effects,
    destructive: plan.destructive,
    paid: plan.paid,
    monthlyCents: plan.cost.monthlyCents,
    monthlyCost: formatPlanCost({ ...plan.cost, oneOffCents: 0 }),
    // Charged once when the plan runs, e.g. a domain's first year. Zero for most plans.
    oneOffCents: plan.cost.oneOffCents ?? 0,
    costLines: plan.cost.lines,
    expiresAt: plan.expiresAt.toISOString(),
    createdAt: plan.createdAt.toISOString(),
  };
}

export function approvalUrl(baseUrl: string, planId: string) {
  return `${baseUrl}${approvalPath(planId)}`;
}

function awaitingApproval(
  plan: Plan,
  reason: string,
  baseUrl: string,
): McpToolOutput {
  const url = approvalUrl(baseUrl, plan.id);
  return {
    text: [
      "This change needs approval from a person in Soroi Deploy. Nothing has changed yet.",
      `Reason: ${reason}`,
      `Plan: ${plan.summary}`,
      "Effects:",
      ...plan.effects.map((effect) => `- ${effect}`),
      `Monthly cost: ${formatPlanCost({ ...plan.cost, oneOffCents: 0 })}`,
      ...(plan.cost.oneOffCents
        ? [`Charged once now: ${formatCents(plan.cost.oneOffCents)}`]
        : []),
      `Ask the user to approve or reject it here: ${url}`,
      `The plan expires at ${plan.expiresAt.toISOString()}.`,
      `After the user approves, call get_plan_status with planId "${plan.id}". Soroi Deploy runs the plan when the user approves it in Soroi Deploy. If the status is "approved" but not "executed", call execute_approved_plan.`,
    ].join("\n"),
    data: {
      status: "awaiting_approval",
      approvalUrl: url,
      plan: planForAgent(plan),
    },
  };
}

// Turns the result of runOperation into what the agent reads.
export function operationToolOutput(
  outcome: RunOutcome,
  baseUrl: string,
): McpToolOutput {
  if (!outcome.ok) {
    return {
      isError: true,
      text: `Soroi Deploy refused the request: ${outcome.message}`,
      data: { status: "refused", reason: outcome.reason },
    };
  }
  const { plan, decision } = outcome;
  if ("execution" in outcome) {
    const execution = outcome.execution;
    if (!execution.ok) {
      return {
        isError: true,
        text: `The change failed: ${execution.message}`,
        data: { status: "failed", reason: execution.reason, planId: plan.id },
      };
    }
    return {
      text: `Done: ${execution.plan.summary}`,
      data: {
        status: "executed",
        plan: planForAgent(execution.plan),
        result: execution.result,
      },
    };
  }
  switch (decision.outcome) {
    case "reject":
      return {
        isError: true,
        text: `Soroi Deploy cannot run this change: ${decision.reason}`,
        data: { status: "rejected", reason: decision.reason, planId: plan.id },
      };
    case "await_approval":
      return awaitingApproval(plan, decision.reason, baseUrl);
    case "confirm":
    case "auto":
      // runOperation executes "auto" plans, and "confirm" is only for people. Treat both as waiting.
      return awaitingApproval(plan, "This change needs approval.", baseUrl);
  }
}
