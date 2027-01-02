import type {
  Actor,
  ApprovalDecision,
  PlanChecks,
} from "~/features/operations/operations";
import { capCentsOf } from "~/features/operations/operations";
import { blockedReason } from "~/features/operations/server/guards";

export interface ApprovalRequest {
  actor: Actor;
  plan: {
    destructive: boolean;
    paid: boolean;
    sensitive?: string;
    cost: { monthlyCents: number; oneOffCents?: number };
    checks: PlanChecks;
  };
  // A workspace member planned it, or their agent. Only an owner or admin may approve it.
  needsManager: boolean;
  // Monthly and one-off cost of the paid plans this MCP token auto-approved in the current month.
  autoApprovedThisMonthCents: number;
}

// Decides how a plan proceeds for an actor. A person's own paid or destructive change always
// gets a confirm. An agent's destructive, sensitive or paid change waits for a person.
export function decideApproval(request: ApprovalRequest): ApprovalDecision {
  const { actor, plan } = request;

  if (actor.type === "mcp" && actor.scope === "read") {
    return {
      outcome: "reject",
      reason:
        "This token is read-only. Create a read-write token to make changes.",
    };
  }

  const blocked = blockedReason(plan.checks);
  if (blocked) return { outcome: "reject", reason: blocked };

  if (request.needsManager) {
    return {
      outcome: "await_approval",
      reason:
        "Only an owner or admin of the workspace can approve and run this change. Send them the link.",
    };
  }

  switch (actor.type) {
    case "system":
      return { outcome: "auto" };
    case "user":
      return plan.destructive || plan.paid
        ? { outcome: "confirm" }
        : { outcome: "auto" };
    case "mcp": {
      if (plan.destructive) {
        return {
          outcome: "await_approval",
          reason: "Destructive changes need approval in Soroi Deploy.",
        };
      }
      if (plan.sensitive) {
        return { outcome: "await_approval", reason: plan.sensitive };
      }
      if (!plan.paid) return { outcome: "auto" };
      if (actor.spendCapCents <= 0) {
        return {
          outcome: "await_approval",
          reason: "Paid changes from agents need approval in Soroi Deploy.",
        };
      }
      const remainingCents =
        actor.spendCapCents - request.autoApprovedThisMonthCents;
      return capCentsOf(plan.cost) <= remainingCents
        ? { outcome: "auto" }
        : {
            outcome: "await_approval",
            reason:
              "This change costs more than the token's remaining monthly spend cap.",
          };
    }
  }
}
