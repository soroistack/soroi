import { randomUUID } from "node:crypto";
import type { AuditEventInput } from "~/features/audit/server/service";
import type { PlanStep } from "~/features/operations/bundle";
import type {
  Actor,
  ApprovalDecision,
  Plan,
  PlanReview,
} from "~/features/operations/operations";
import type {
  OperationContext,
  StoredBundleStep,
  WorkspaceRow,
} from "~/features/operations/server/define-operation";
import type { Guards } from "~/features/operations/server/guards";
import type { OperationRegistry } from "~/features/operations/server/registry";
import type { MemberAccess } from "~/features/workspaces/member-access";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod/v4";
import { getUsers } from "~/features/accounts/server/service";
import {
  recordEvent,
  recordEvents,
  redactSecrets,
} from "~/features/audit/server/service";
import {
  MAX_BATCH_PLANS,
  MEMBER_PLAN_TTL_MS,
  PLAN_TTL_MS,
} from "~/features/operations/operations";
import { recordActions } from "~/features/operations/server/action-tracker";
import { decideApproval } from "~/features/operations/server/approval-policy";
import {
  blockedReason,
  defaultGuards,
  runGuards,
} from "~/features/operations/server/guards";
import { hashInput } from "~/features/operations/server/input-hash";
import {
  auditActorOf,
  failureMessage,
  planEvent,
} from "~/features/operations/server/plan-audit";
import { operationRegistry } from "~/features/operations/server/registry";
import { OperationPlan } from "~/features/operations/server/schema";
import {
  MANAGERS_ONLY,
  memberAccess,
} from "~/features/workspaces/member-access";
import { resolveWorkspace } from "~/features/workspaces/server/service";
import { canManageWorkspace } from "~/features/workspaces/workspaces";

export interface OperationsDeps {
  registry: OperationRegistry;
  guards: Guards;
}

export const defaultOperationsDeps: OperationsDeps = {
  registry: operationRegistry,
  guards: defaultGuards,
};

export type RefusalReason =
  | "unknown_operation"
  | "invalid_input"
  | "workspace_suspended"
  | "forbidden"
  | "not_found"
  | "not_pending"
  | "not_approved"
  | "expired"
  | "input_mismatch"
  | "blocked"
  | "failed";

export interface Refusal {
  ok: false;
  reason: RefusalReason;
  message: string;
}

type PlanRow = typeof OperationPlan.$inferSelect;

function refuse(reason: RefusalReason, message: string): Refusal {
  return { ok: false, reason, message };
}

const NOT_FOUND = refuse("not_found", "Plan not found.");
const NOT_ALLOWED = refuse("forbidden", MANAGERS_ONLY);

function isExpired(row: PlanRow, now: Date) {
  return (
    (row.status === "pending" || row.status === "approved") &&
    row.expiresAt.getTime() <= now.getTime()
  );
}

// The client sees a step without its stored input.
function planStepOf(step: StoredBundleStep): PlanStep {
  return {
    position: step.position,
    key: step.key,
    title: step.title,
    operation: step.operation,
    summary: step.summary,
    effects: step.effects,
    destructive: step.destructive,
    paid: step.paid,
    cost: step.cost,
    waitsFor: step.waitsFor,
  };
}

function reviewOf(row: PlanRow): PlanReview | null {
  if (row.rejectedAt) {
    return { approved: false, at: row.rejectedAt, userId: row.rejectedBy };
  }
  if (row.approvedAt) {
    return { approved: true, at: row.approvedAt, userId: row.approvedBy };
  }
  return null;
}

function toPlan(row: PlanRow, now = new Date()): Plan {
  return {
    id: row.id,
    operation: row.operation,
    workspaceId: row.workspaceId,
    subject: row.plan.subject,
    summary: row.plan.summary,
    effects: row.plan.effects,
    destructive: row.plan.destructive,
    paid: row.plan.paid,
    sensitive: row.plan.sensitive !== undefined,
    cost: row.plan.cost,
    checks: row.plan.checks,
    status: isExpired(row, now) ? "expired" : row.status,
    actor: row.actor,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    executedAt: row.executedAt,
    error: row.error,
    review: reviewOf(row),
    steps: row.plan.bundle?.steps.map(planStepOf) ?? null,
  };
}

async function loadPlan(db: DbOrTx, planId: string, workspaceId: string) {
  if (!z.uuid().safeParse(planId).success) return null;
  const [row] = await db
    .select()
    .from(OperationPlan)
    .where(
      and(
        eq(OperationPlan.id, planId),
        eq(OperationPlan.workspaceId, workspaceId),
      ),
    );
  return row ?? null;
}

async function roleOf(db: DbOrTx, userId: string, workspaceId: string) {
  return (await resolveWorkspace(db, userId, workspaceId))?.role ?? null;
}

// What the actor may do with this plan. An agent has the role of the person who connected it.
// Null when that person is not in the workspace.
async function actorAccess(
  db: DbOrTx,
  args: {
    actor: Actor;
    workspaceId: string;
    operation: string;
    plan: { paid: boolean; destructive: boolean; sensitive?: string };
  },
): Promise<MemberAccess | null> {
  if (args.actor.type === "system") return "run";
  const role = await roleOf(db, args.actor.userId, args.workspaceId);
  if (!role) return null;
  return canManageWorkspace(role)
    ? "run"
    : memberAccess(args.operation, args.plan);
}

function startOfMonthUtc(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

// Monthly plus one-off cost of paid plans the token got without a person's approval this month.
async function autoApprovedSpendCents(db: DbOrTx, tokenId: string, now: Date) {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum((${OperationPlan.plan}->'cost'->>'monthlyCents')::integer + coalesce((${OperationPlan.plan}->'cost'->>'oneOffCents')::integer, 0)), 0)::integer`,
    })
    .from(OperationPlan)
    .where(
      and(
        sql`${OperationPlan.actor}->>'tokenId' = ${tokenId}`,
        eq(OperationPlan.autoApproved, true),
        inArray(OperationPlan.status, ["approved", "executing", "executed"]),
        gte(OperationPlan.approvedAt, startOfMonthUtc(now)),
      ),
    );
  return row?.total ?? 0;
}

// Validates the input, builds and stores the plan, and decides how it proceeds.
// The caller executes the plan right away only when the decision is "auto".
export async function planOperation(
  db: DbOrTx,
  args: {
    workspace: WorkspaceRow;
    actor: Actor;
    operation: string;
    input: unknown;
  },
  deps = defaultOperationsDeps,
): Promise<{ ok: true; plan: Plan; decision: ApprovalDecision } | Refusal> {
  const { workspace, actor } = args;
  const operation = deps.registry.get(args.operation);
  if (!operation) {
    return refuse(
      "unknown_operation",
      `Unknown operation "${args.operation}".`,
    );
  }
  if (workspace.status === "suspended" && actor.type !== "system") {
    return refuse("workspace_suspended", "This workspace is suspended.");
  }
  const parsed = operation.input.safeParse(args.input);
  if (!parsed.success) {
    return refuse("invalid_input", z.prettifyError(parsed.error));
  }

  const ctx: OperationContext = {
    db,
    workspace,
    actor,
    registry: deps.registry,
  };
  const draft = await operation.plan(ctx, parsed.data);
  const access = await actorAccess(db, {
    actor,
    workspaceId: workspace.id,
    operation: operation.name,
    plan: draft,
  });
  if (!access || access === "refuse") return NOT_ALLOWED;
  const checks = await runGuards(deps.guards, ctx, draft);
  const now = new Date();

  const { row, decision } = await db.transaction(async (tx) => {
    let autoApprovedThisMonthCents = 0;
    if (actor.type === "mcp" && draft.paid) {
      // Serializes paid plans per token, so two parallel requests cannot both use the last of the cap.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`mcp-spend:${actor.tokenId}`}))`,
      );
      autoApprovedThisMonthCents = await autoApprovedSpendCents(
        tx,
        actor.tokenId,
        now,
      );
    }
    const decision = decideApproval({
      actor,
      plan: { ...draft, checks },
      needsManager: access === "ask",
      autoApprovedThisMonthCents,
    });
    const auto = decision.outcome === "auto";
    const [row] = await tx
      .insert(OperationPlan)
      .values({
        workspaceId: workspace.id,
        operation: operation.name,
        input: parsed.data,
        inputHash: hashInput(parsed.data),
        plan: { ...draft, checks },
        actor,
        status: auto
          ? "approved"
          : decision.outcome === "reject"
            ? "rejected"
            : "pending",
        autoApproved: auto,
        approvedAt: auto ? now : null,
        rejectedAt: decision.outcome === "reject" ? now : null,
        expiresAt: new Date(
          now.getTime() + (access === "ask" ? MEMBER_PLAN_TTL_MS : PLAN_TTL_MS),
        ),
      })
      .returning();
    if (!row) throw new Error("Operation plan insert returned no row.");

    const auditActor = auditActorOf(actor);
    const events: AuditEventInput[] = [
      {
        ...planEvent(row, auditActor, {
          effects: draft.effects,
          decision: decision.outcome,
        }),
        type: "operation.planned",
      },
    ];
    if (decision.outcome === "auto") {
      events.push({
        ...planEvent(row, auditActor, { automatic: true }),
        type: "operation.approved",
      });
    }
    if (decision.outcome === "reject") {
      events.push({
        ...planEvent(row, auditActor, { reason: decision.reason }),
        type: "operation.rejected",
      });
    }
    await recordEvents(tx, events);
    return { row, decision };
  });

  return { ok: true, plan: toPlan(row, now), decision };
}

// Plans the operation and executes it at once when the approval policy allows it.
export async function runOperation(
  db: DbOrTx,
  args: Parameters<typeof planOperation>[1],
  deps = defaultOperationsDeps,
) {
  const planned = await planOperation(db, args, deps);
  if (!planned.ok || planned.decision.outcome !== "auto") return planned;
  const execution = await executePlan(
    db,
    { planId: planned.plan.id, workspace: args.workspace, actor: args.actor },
    deps,
  );
  return { ...planned, execution };
}

async function markExpired(db: DbOrTx, row: PlanRow) {
  await db
    .update(OperationPlan)
    .set({ status: "expired" })
    .where(
      and(
        eq(OperationPlan.id, row.id),
        inArray(OperationPlan.status, ["pending", "approved"]),
      ),
    );
  return refuse("expired", "This plan expired. Plan the change again.");
}

function inputMatches(row: PlanRow) {
  return hashInput(row.input) === row.inputHash;
}

const INPUT_MISMATCH = refuse(
  "input_mismatch",
  "The stored input does not match the plan. Plan the change again.",
);

// Plans a person approved or rejected together. Each plan still gets its own audit event.
interface PlanBatch {
  id: string;
  size: number;
}

function batchDetails(batch: PlanBatch | undefined) {
  return batch ? { batchId: batch.id, batchSize: batch.size } : {};
}

// An owner or admin approves a pending plan, or a member a plan they could run themselves.
// The approval binds to the stored input.
export async function approvePlan(
  db: DbOrTx,
  args: {
    planId: string;
    workspace: WorkspaceRow;
    user: { id: string };
    batch?: PlanBatch;
  },
): Promise<{ ok: true; plan: Plan } | Refusal> {
  const { workspace, user } = args;
  const role = await roleOf(db, user.id, workspace.id);
  if (!role) return NOT_FOUND;
  const row = await loadPlan(db, args.planId, workspace.id);
  if (!row) return NOT_FOUND;
  if (
    !canManageWorkspace(role) &&
    memberAccess(row.operation, row.plan) !== "run"
  ) {
    return NOT_ALLOWED;
  }
  const now = new Date();
  if (isExpired(row, now)) return markExpired(db, row);
  if (row.status !== "pending") {
    return refuse("not_pending", `This plan is already ${row.status}.`);
  }
  if (!inputMatches(row)) return INPUT_MISMATCH;

  return db.transaction(async (tx) => {
    const [approved] = await tx
      .update(OperationPlan)
      .set({ status: "approved", approvedBy: user.id, approvedAt: now })
      .where(
        and(
          eq(OperationPlan.id, row.id),
          eq(OperationPlan.status, "pending"),
          gt(OperationPlan.expiresAt, now),
        ),
      )
      .returning();
    if (!approved) {
      return refuse("not_pending", "This plan is no longer pending.");
    }
    await recordEvent(tx, {
      ...planEvent(
        approved,
        { type: "user", id: user.id, label: null },
        batchDetails(args.batch),
      ),
      type: "operation.approved",
    });
    return { ok: true as const, plan: toPlan(approved, now) };
  });
}

// Rejects a plan that has not run yet. A member may only take back a plan that they or their agent made.
export async function rejectPlan(
  db: DbOrTx,
  args: {
    planId: string;
    workspace: WorkspaceRow;
    user: { id: string };
    batch?: PlanBatch;
  },
): Promise<{ ok: true; plan: Plan } | Refusal> {
  const { workspace, user } = args;
  const role = await roleOf(db, user.id, workspace.id);
  if (!role) return NOT_FOUND;
  const row = await loadPlan(db, args.planId, workspace.id);
  if (!row) return NOT_FOUND;
  const own = row.actor.type !== "system" && row.actor.userId === user.id;
  if (!own && !canManageWorkspace(role)) return NOT_ALLOWED;
  const now = new Date();

  return db.transaction(async (tx) => {
    const [rejected] = await tx
      .update(OperationPlan)
      .set({ status: "rejected", rejectedBy: user.id, rejectedAt: now })
      .where(
        and(
          eq(OperationPlan.id, row.id),
          inArray(OperationPlan.status, ["pending", "approved"]),
        ),
      )
      .returning();
    if (!rejected) {
      return refuse("not_pending", `This plan is already ${row.status}.`);
    }
    await recordEvent(tx, {
      ...planEvent(
        rejected,
        { type: "user", id: user.id, label: null },
        batchDetails(args.batch),
      ),
      type: "operation.rejected",
    });
    return { ok: true as const, plan: toPlan(rejected, now) };
  });
}

export type BatchOutcome =
  | { planId: string; ok: true; plan: Plan }
  | ({ planId: string } & Refusal);

// A person approves or rejects several plans with one confirmation. Each plan goes through
// approvePlan or rejectPlan on its own, so one stale plan does not stop the others.
export async function decidePlans(
  db: DbOrTx,
  args: {
    decision: "approve" | "reject";
    planIds: string[];
    workspace: WorkspaceRow;
    user: { id: string };
  },
): Promise<{ ok: true; results: BatchOutcome[] } | Refusal> {
  const { workspace, user } = args;
  const planIds = [...new Set(args.planIds)];
  const role = await roleOf(db, user.id, workspace.id);
  if (!role) return NOT_FOUND;
  if (!canManageWorkspace(role)) return NOT_ALLOWED;
  const batch = { id: randomUUID(), size: planIds.length };
  const decide = args.decision === "approve" ? approvePlan : rejectPlan;
  const results: BatchOutcome[] = [];
  // One at a time: each decision is its own short transaction.
  for (const planId of planIds) {
    const outcome = await decide(db, { planId, workspace, user, batch });
    results.push({ planId, ...outcome });
  }
  return { ok: true, results };
}

// Runs an approved plan once. The status change to "executing" is the lock, so parallel calls cannot run it twice.
export async function executePlan(
  db: DbOrTx,
  args: { planId: string; workspace: WorkspaceRow; actor: Actor },
  deps = defaultOperationsDeps,
): Promise<
  { ok: true; plan: Plan; result: ReturnType<typeof redactSecrets> } | Refusal
> {
  const { workspace, actor } = args;
  if (actor.type === "mcp" && actor.scope === "read") {
    return refuse("forbidden", "This token is read-only.");
  }
  const requested = await loadPlan(db, args.planId, workspace.id);
  if (!requested) return NOT_FOUND;
  // Asked again here, because the person's role may have changed since the approval.
  const access = await actorAccess(db, {
    actor,
    workspaceId: workspace.id,
    operation: requested.operation,
    plan: requested.plan,
  });
  if (!access) return NOT_FOUND;
  if (access !== "run") return NOT_ALLOWED;
  if (workspace.status === "suspended" && actor.type !== "system") {
    return refuse("workspace_suspended", "This workspace is suspended.");
  }
  const now = new Date();

  // The only gate against double execution: one caller moves the plan from approved to executing.
  const [claimed] = await db
    .update(OperationPlan)
    .set({ status: "executing" })
    .where(
      and(
        eq(OperationPlan.id, args.planId),
        eq(OperationPlan.workspaceId, workspace.id),
        eq(OperationPlan.status, "approved"),
        gt(OperationPlan.expiresAt, now),
      ),
    )
    .returning();
  if (!claimed) {
    const row = await loadPlan(db, args.planId, workspace.id);
    if (!row) return NOT_FOUND;
    if (isExpired(row, now)) return markExpired(db, row);
    return row.status === "pending"
      ? refuse("not_approved", "This plan is waiting for approval.")
      : refuse("not_approved", `This plan is already ${row.status}.`);
  }

  const auditActor = auditActorOf(actor);
  const fail = async (refusal: Refusal) => {
    await db.transaction(async (tx) => {
      await tx
        .update(OperationPlan)
        .set({ status: "failed", error: refusal.message })
        .where(eq(OperationPlan.id, claimed.id));
      await recordEvent(tx, {
        ...planEvent(claimed, auditActor, {
          reason: refusal.reason,
          error: refusal.message,
        }),
        type: "operation.failed",
      });
    });
    return refusal;
  };

  const operation = deps.registry.get(claimed.operation);
  if (!operation) {
    return fail(
      refuse("unknown_operation", `Unknown operation "${claimed.operation}".`),
    );
  }
  if (!inputMatches(claimed)) return fail(INPUT_MISMATCH);
  const parsed = operation.input.safeParse(claimed.input);
  if (!parsed.success) return fail(INPUT_MISMATCH);

  const ctx: OperationContext = {
    db,
    workspace,
    actor,
    registry: deps.registry,
  };
  const checks = await runGuards(deps.guards, ctx, claimed.plan);
  const blocked = blockedReason(checks);
  if (blocked) return fail(refuse("blocked", blocked));

  let result: unknown;
  try {
    result = await operation.execute(
      {
        ...ctx,
        planId: claimed.id,
        draft: claimed.plan,
        trackActions: (hetznerProjectId, actions) =>
          recordActions(db, { planId: claimed.id, hetznerProjectId, actions }),
      },
      parsed.data,
    );
  } catch (error) {
    return fail(refuse("failed", failureMessage(error)));
  }

  const stored = redactSecrets(result);
  const executed = await db.transaction(async (tx) => {
    const [executed] = await tx
      .update(OperationPlan)
      .set({ status: "executed", executedAt: new Date(), result: stored })
      .where(eq(OperationPlan.id, claimed.id))
      .returning();
    if (!executed) throw new Error("Executed plan disappeared.");
    await recordEvent(tx, {
      ...planEvent(executed, auditActor),
      type: "operation.executed",
    });
    return executed;
  });
  return { ok: true, plan: toPlan(executed), result: stored };
}

export async function getPlan(
  db: DbOrTx,
  args: { planId: string; workspaceId: string },
) {
  const row = await loadPlan(db, args.planId, args.workspaceId);
  return row ? { ...toPlan(row), result: row.result } : null;
}

// The stored plan with its inputs, for features that act on a plan before it runs
// (e.g. domains pay the invoice of the plan's purchase). Never send it to the client as is.
export async function getStoredPlan(
  db: DbOrTx,
  args: { planId: string; workspaceId: string },
) {
  const row = await loadPlan(db, args.planId, args.workspaceId);
  if (!row) return null;
  return {
    id: row.id,
    operation: row.operation,
    status: toPlan(row).status,
    input: row.input,
    draft: row.plan,
    actor: row.actor,
  };
}

export async function listPendingPlans(db: DbOrTx, workspaceId: string) {
  const now = new Date();
  const rows = await db
    .select()
    .from(OperationPlan)
    .where(
      and(
        eq(OperationPlan.workspaceId, workspaceId),
        eq(OperationPlan.status, "pending"),
        gt(OperationPlan.expiresAt, now),
      ),
    )
    .orderBy(desc(OperationPlan.createdAt))
    .limit(MAX_BATCH_PLANS);
  return rows.map((row) => toPlan(row, now));
}

// Names come from Soroi Account, so a renamed person shows their current name.
export async function withPersonNames<T extends Plan>(plans: T[]) {
  const people = await getUsers(
    plans.flatMap((plan) => [
      ...(plan.review?.userId ? [plan.review.userId] : []),
      ...(plan.actor.type === "user" ? [plan.actor.userId] : []),
    ]),
  );
  return plans.map((plan) => ({
    ...plan,
    actorName:
      plan.actor.type === "user"
        ? (people.get(plan.actor.userId)?.name ?? null)
        : null,
    reviewerName: plan.review?.userId
      ? (people.get(plan.review.userId)?.name ?? null)
      : null,
  }));
}

// Plans a person approved or rejected, and agent plans that expired without an answer. Newest
// first. The cursor is the ID of the last plan on the previous page.
export async function listReviewedPlans(
  db: DbOrTx,
  workspaceId: string,
  page: { cursor?: string | null; limit: number },
) {
  const { cursor, limit } = page;
  const now = new Date();
  const rows = await db
    .select()
    .from(OperationPlan)
    .where(
      and(
        eq(OperationPlan.workspaceId, workspaceId),
        or(
          isNotNull(OperationPlan.approvedBy),
          isNotNull(OperationPlan.rejectedBy),
          and(
            inArray(OperationPlan.status, ["pending", "expired"]),
            lte(OperationPlan.expiresAt, now),
            sql`${OperationPlan.actor}->>'type' in ('mcp', 'assistant')`,
          ),
        ),
        cursor
          ? sql`(${OperationPlan.createdAt}, ${OperationPlan.id}) < (select c.created_at, c.id from ${OperationPlan} c where c.id = ${cursor} and c.workspace_id = ${workspaceId})`
          : undefined,
      ),
    )
    .orderBy(desc(OperationPlan.createdAt), desc(OperationPlan.id))
    .limit(limit + 1);
  const items = await withPersonNames(
    rows.slice(0, limit).map((row) => toPlan(row, now)),
  );
  return {
    items,
    nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null,
  };
}
