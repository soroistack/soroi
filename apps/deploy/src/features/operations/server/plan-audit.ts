import type { AuditActor } from "~/features/audit/server/service";
import type { Actor } from "~/features/operations/operations";
import type { OperationPlan } from "~/features/operations/server/schema";
import { TRPCError } from "@trpc/server";
import { mcpAuditLabel } from "~/features/audit/audit";
import { SYSTEM_AUDIT_ACTOR } from "~/features/audit/server/service";

export type PlanRow = typeof OperationPlan.$inferSelect;

export function auditActorOf(actor: Actor): AuditActor {
  switch (actor.type) {
    case "system":
      return SYSTEM_AUDIT_ACTOR;
    case "mcp":
      return {
        type: "mcp",
        id: actor.userId,
        label: mcpAuditLabel(actor),
      };
    case "user":
      return { type: "user", id: actor.userId, label: null };
  }
}

export function planEvent(
  row: PlanRow,
  actor: AuditActor,
  details: Record<string, unknown> = {},
) {
  return {
    workspaceId: row.workspaceId,
    actor,
    subject: row.plan.subject,
    details: {
      planId: row.id,
      operation: row.operation,
      summary: row.plan.summary,
      monthlyCents: row.plan.cost.monthlyCents,
      ...(row.plan.cost.oneOffCents
        ? { oneOffCents: row.plan.cost.oneOffCents }
        : {}),
      ...(row.plan.sensitive ? { sensitive: row.plan.sensitive } : {}),
      ...details,
    },
  };
}

// A TRPCError message is written for people. Other errors may hold internals, so they stay in the log.
export function failureMessage(error: unknown) {
  if (error instanceof TRPCError) return error.message;
  console.error("Operation execute failed", error);
  return "The operation failed. Soroi Deploy logged the error.";
}
