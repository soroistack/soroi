import { createHash } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import type { Clock } from "~/providers/hetzner/clock";
import { asc, eq } from "drizzle-orm";
import {
  OperationAction,
  OperationPlanStep,
} from "~/features/operations/server/schema";
import { getPlan } from "~/features/operations/server/service";
import { systemClock } from "~/providers/hetzner/clock";

const FINAL_PLAN_STATUSES = new Set([
  "executed",
  "failed",
  "rejected",
  "expired",
]);
const POLL_MS = 1000;
// A stream never outlives a slow server create by much. The client can subscribe again.
const MAX_WATCH_MS = 30 * 60 * 1000;

export async function readPlanProgress(
  db: DbOrTx,
  args: { planId: string; workspaceId: string },
) {
  const plan = await getPlan(db, args);
  if (!plan) return null;
  const actions = await db
    .select({
      id: OperationAction.id,
      hetznerActionId: OperationAction.hetznerActionId,
      stepPosition: OperationAction.stepPosition,
      command: OperationAction.command,
      status: OperationAction.status,
      progress: OperationAction.progress,
      error: OperationAction.error,
      startedAt: OperationAction.startedAt,
      finishedAt: OperationAction.finishedAt,
    })
    .from(OperationAction)
    .where(eq(OperationAction.planId, plan.id))
    .orderBy(
      asc(OperationAction.createdAt),
      asc(OperationAction.hetznerActionId),
    );
  return {
    planId: plan.id,
    operation: plan.operation,
    summary: plan.summary,
    status: plan.status,
    error: plan.error,
    actions,
    steps: plan.steps ? await readSteps(db, plan.id, plan.steps) : [],
  };
}

// Bundle steps with their live status. Steps without a row have not started.
async function readSteps(
  db: DbOrTx,
  planId: string,
  planned: { position: number; key: string; title: string; summary: string }[],
) {
  const rows = await db
    .select({
      position: OperationPlanStep.position,
      status: OperationPlanStep.status,
      result: OperationPlanStep.result,
      error: OperationPlanStep.error,
    })
    .from(OperationPlanStep)
    .where(eq(OperationPlanStep.planId, planId));
  const byPosition = new Map(rows.map((row) => [row.position, row]));
  return planned.map((step) => {
    const row = byPosition.get(step.position);
    return {
      position: step.position,
      key: step.key,
      title: step.title,
      summary: step.summary,
      status: row?.status ?? "pending",
      result: row?.result ?? null,
      error: row?.error ?? null,
    };
  });
}

export type PlanProgress = NonNullable<
  Awaited<ReturnType<typeof readPlanProgress>>
>;

// True when the plan reached a final status and no Hetzner action still runs.
export function isPlanSettled(progress: PlanProgress) {
  return (
    FINAL_PLAN_STATUSES.has(progress.status) &&
    progress.actions.every((action) => action.status !== "running")
  );
}

// Content-based event ID, so a reconnect with the same state does not count as a change.
export function progressEventId(progress: PlanProgress) {
  return createHash("sha256")
    .update(JSON.stringify(progress))
    .digest("base64url")
    .slice(0, 16);
}

// Reads the plan and its actions about once a second and yields each change.
// The action poller job writes the progress. This only reads the database.
export async function* watchPlanProgress(
  db: DbOrTx,
  args: {
    planId: string;
    workspaceId: string;
    signal?: AbortSignal;
    clock?: Clock;
    pollMs?: number;
    maxWatchMs?: number;
  },
): AsyncGenerator<PlanProgress> {
  const clock = args.clock ?? systemClock;
  const deadline = clock.now() + (args.maxWatchMs ?? MAX_WATCH_MS);
  let lastId: string | null = null;
  while (!args.signal?.aborted) {
    const progress = await readPlanProgress(db, args);
    if (!progress) return;
    const id = progressEventId(progress);
    if (id !== lastId) {
      lastId = id;
      yield progress;
    }
    if (isPlanSettled(progress) || clock.now() >= deadline) return;
    try {
      await clock.sleep(args.pollMs ?? POLL_MS, args.signal);
    } catch {
      return;
    }
  }
}
