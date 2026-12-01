import type { z } from "zod/v4";
import type { AuditSubject } from "~/features/audit/server/service";
import type { PlanStep } from "~/features/operations/bundle";
import type {
  Actor,
  PlanCost,
  QuotaDelta,
} from "~/features/operations/operations";
import type { OperationRegistry } from "~/features/operations/server/registry";
import type { Workspace } from "~/features/workspaces/server/schema";
import type { DbOrTx } from "~/platform/db";

export type WorkspaceRow = typeof Workspace.$inferSelect;

export interface OperationContext {
  db: DbOrTx;
  workspace: WorkspaceRow;
  actor: Actor;
  // The engine sets it. Plan bundles look up their steps' operations here.
  registry?: OperationRegistry;
}

export interface ExecuteContext extends OperationContext {
  planId: string;
  // The stored plan the person approved. Plan bundles read their resolved steps from it.
  draft?: PlanDraft;
  // Stores Hetzner action IDs so the poller can follow their progress.
  trackActions: (
    hetznerProjectId: string,
    actions: { id: number; command: string }[],
  ) => Promise<void>;
}

// What an operation's plan() returns. The engine adds the ID, checks, status and expiry.
export interface PlanDraft {
  summary: string;
  // Exact lines the person approves, e.g. "Delete server web-1 (CX23, fsn1) and its 2 IPs".
  effects: string[];
  destructive: boolean;
  paid: boolean;
  // Why an agent needs a person for this free change, e.g. it runs a new command with the
  // app's secrets or opens a port. A signed-in person is not asked again.
  sensitive?: string;
  cost: PlanCost;
  // Quota the plan uses. The quota guard checks it. Leave it out when the plan uses no quota.
  quota?: QuotaDelta;
  // What the audit events point at.
  subject: AuditSubject;
  // Only plan bundles set it: the steps in run order, with inputs that may hold references.
  bundle?: { steps: StoredBundleStep[] };
}

export interface StoredBundleStep extends PlanStep {
  input: unknown;
  sensitive?: string;
  subject: AuditSubject;
}

// Method syntax keeps the input parameter bivariant, so typed operations fit in one registry.
export interface OperationDefinition<TInput = unknown, TResult = unknown> {
  name: string;
  // One or two plain sentences. MCP shows it to agents as the tool description.
  description: string;
  // MCP and assistant tool name. Defaults to the name with dots as underscores.
  toolName?: string;
  // Plan bundles cannot be a step of another bundle.
  kind?: "bundle";
  // Not listed as an MCP or assistant tool. Set it when a hand-written tool wraps the operation,
  // e.g. to keep secret values out of the input (app.set_env and set_app_env).
  hiddenFromTools?: boolean;
  // Must be JSON-safe and idempotent: the engine parses the stored output again before execute.
  input: z.ZodType<TInput>;
  plan(ctx: OperationContext, input: TInput): Promise<PlanDraft>;
  execute(ctx: ExecuteContext, input: TInput): Promise<TResult>;
}

export function defineOperation<TInput, TResult>(
  definition: OperationDefinition<TInput, TResult>,
) {
  return definition;
}

export const FREE: PlanCost = { lines: [], monthlyCents: 0 };
