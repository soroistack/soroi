import type { z } from "zod/v4";
import type { AuditSubject } from "~/features/audit/server/service";
import type {
  Actor,
  PlanCost,
  QuotaDelta,
} from "~/features/operations/operations";
import type { Workspace } from "~/features/workspaces/server/schema";
import type { DbOrTx } from "~/platform/db";

export type WorkspaceRow = typeof Workspace.$inferSelect;

export interface OperationContext {
  db: DbOrTx;
  workspace: WorkspaceRow;
  actor: Actor;
}

export interface ExecuteContext extends OperationContext {
  planId: string;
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
  cost: PlanCost;
  // Quota the plan uses. The quota guard checks it. Leave it out when the plan uses no quota.
  quota?: QuotaDelta;
  // What the audit events point at.
  subject: AuditSubject;
}

// Method syntax keeps the input parameter bivariant, so typed operations fit in one registry.
export interface OperationDefinition<TInput = unknown, TResult = unknown> {
  name: string;
  // One or two plain sentences. MCP shows it to agents as the tool description.
  description: string;
  // MCP and assistant tool name. Defaults to the name with dots as underscores.
  toolName?: string;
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
