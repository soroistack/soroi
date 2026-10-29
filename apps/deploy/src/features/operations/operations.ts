import { z } from "zod/v4";

export const PLAN_STATUSES = [
  "pending",
  "approved",
  "executing",
  "rejected",
  "executed",
  "failed",
  "expired",
] as const;

export const MCP_SCOPES = ["read", "write"] as const;

export const ACTION_STATUSES = ["running", "success", "error"] as const;

export const PLAN_TTL_MS = 15 * 60 * 1000;

export type PlanStatus = (typeof PLAN_STATUSES)[number];
export type McpScope = (typeof MCP_SCOPES)[number];
export type ActionStatus = (typeof ACTION_STATUSES)[number];

// Who asks for an operation. MCP tokens carry their scope and per-token monthly spend cap.
export type Actor =
  | { type: "user"; userId: string }
  | {
      type: "mcp";
      userId: string;
      tokenId: string;
      scope: McpScope;
      spendCapCents: number;
    }
  | { type: "assistant"; userId: string }
  | { type: "system" };

export type CheckResult = { ok: true } | { ok: false; reason: string };

export interface PlanChecks {
  quota: CheckResult;
  spendCap: CheckResult;
}

export interface PlanCost {
  lines: { label: string; monthlyCents: number }[];
  monthlyCents: number;
}

export interface Plan {
  id: string;
  operation: string;
  workspaceId: string;
  summary: string;
  effects: string[];
  destructive: boolean;
  paid: boolean;
  cost: PlanCost;
  checks: PlanChecks;
  status: PlanStatus;
  actor: Actor;
  expiresAt: Date;
  createdAt: Date;
  executedAt: Date | null;
  error: string | null;
}

// What happens after planning.
// auto: execute now. confirm: the UI user confirms in a dialog.
// await_approval: a person approves the plan in the Orbit UI. reject: the plan cannot run.
export type ApprovalDecision =
  | { outcome: "auto" }
  | { outcome: "confirm" }
  | { outcome: "await_approval"; reason: string }
  | { outcome: "reject"; reason: string };

export const planIdInput = z.object({ planId: z.uuid() });

export const planOperationInput = z.object({
  operation: z.string().min(1).max(100),
  input: z.unknown(),
});
