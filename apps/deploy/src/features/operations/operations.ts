import type { PlanStep } from "~/features/operations/bundle";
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
export const MEMBER_PLAN_TTL_MS = 24 * 60 * 60 * 1000;

export type PlanStatus = (typeof PLAN_STATUSES)[number];
export type McpScope = (typeof MCP_SCOPES)[number];
export type ActionStatus = (typeof ACTION_STATUSES)[number];

// Who asks for an operation. MCP agents carry their scope and per-agent monthly spend cap.
// tokenId names the agent's connection; label is its name, e.g. "Claude Code". Plans of old grants have no label.
export type Actor =
  | { type: "user"; userId: string }
  | {
      type: "mcp";
      userId: string;
      tokenId: string;
      scope: McpScope;
      spendCapCents: number;
      label?: string;
    }
  | { type: "system" };

// The actor of a stored plan. Old plans of the removed in-app assistant hold the "assistant" actor.
// Nothing creates it now. Readers show it, so old rows still render.
export type StoredActor = Actor | { type: "assistant"; userId: string };

export type CheckResult = { ok: true } | { ok: false; reason: string };

export interface PlanChecks {
  quota: CheckResult;
  spendCap: CheckResult;
}

// What a plan adds to the workspace's quota counters. Negative numbers free quota.
// Example for a new server: { servers: 1, serverType: "cx23", primaryIpv4: 1 }.
export interface QuotaDelta {
  servers?: number;
  // The server type the plan creates or resizes to. Dedicated vCPU types need the quota for them.
  serverType?: string;
  volumeGb?: number;
  managedDatabases?: number;
  primaryIpv4?: number;
  loadBalancers?: number;
}

// One-off amounts (e.g. a domain's first year) are charged once when the plan runs.
export interface PlanCost {
  lines: { label: string; monthlyCents: number; oneOffCents?: number }[];
  monthlyCents: number;
  oneOffCents?: number;
  // A price list Soroi Deploy cannot quote, e.g. Object Storage's base fee. Never shown as free.
  billedSeparately?: boolean;
}

// What an MCP token's auto-approve cap counts: the monthly price plus any one-off charge.
export function capCentsOf(
  cost: Pick<PlanCost, "monthlyCents" | "oneOffCents">,
) {
  return cost.monthlyCents + (cost.oneOffCents ?? 0);
}

// What a plan acts on, e.g. { type: "server", id: "…", label: "web-1" }.
export interface PlanSubject {
  type: string;
  id: string | null;
  label: string;
}

// Who approved or rejected a plan, and when. userId is null when the approval policy decided it.
export interface PlanReview {
  approved: boolean;
  at: Date;
  userId: string | null;
}

export interface Plan {
  id: string;
  operation: string;
  workspaceId: string;
  subject: PlanSubject;
  summary: string;
  effects: string[];
  destructive: boolean;
  paid: boolean;
  sensitive: boolean;
  cost: PlanCost;
  checks: PlanChecks;
  status: PlanStatus;
  actor: StoredActor;
  expiresAt: Date;
  createdAt: Date;
  executedAt: Date | null;
  error: string | null;
  // Null while the plan waits, and when it expired without an answer.
  review: PlanReview | null;
  // The steps of a plan bundle, in run order. Null for a single operation.
  steps: PlanStep[] | null;
}

// What happens after planning.
// auto: execute now. confirm: the UI user confirms in a dialog.
// await_approval: a person approves the plan in the Dokkr UI. reject: the plan cannot run.
export type ApprovalDecision =
  | { outcome: "auto" }
  | { outcome: "confirm" }
  | { outcome: "await_approval"; reason: string }
  | { outcome: "reject"; reason: string };

export const planIdInput = z.object({ planId: z.uuid() });

// How many plans the Approvals page lists, and how many a person may approve or reject with one confirmation.
export const MAX_BATCH_PLANS = 100;

export const planHistoryInput = z.object({
  cursor: z.uuid().nullish(),
  limit: z.number().int().min(1).max(100).default(20),
});

export const planOperationInput = z.object({
  operation: z.string().min(1).max(100),
  input: z.unknown(),
});
