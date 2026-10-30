import type { ActionStatus } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import { and, eq, isNull, lte, or } from "drizzle-orm";
import { OperationAction } from "~/features/operations/server/schema";

export interface ActionUpdate {
  hetznerActionId: number;
  status: ActionStatus;
  progress: number;
  error: { code: string; message: string } | null;
  startedAt: Date | null;
  finishedAt: Date | null;
}

// Reads the current state of actions in one Hetzner project. The Hetzner provider supplies it.
export type ActionSource = (
  hetznerProjectId: string,
  actionIds: number[],
) => Promise<ActionUpdate[]>;

const FIRST_POLL_MS = 1000;
const MAX_POLL_MS = 10_000;
const IDS_PER_REQUEST = 25;

// 1 s, 2 s, 4 s, 8 s, then every 10 s.
export function nextPollDelayMs(pollCount: number) {
  return Math.min(FIRST_POLL_MS * 2 ** Math.max(0, pollCount), MAX_POLL_MS);
}

export async function recordActions(
  db: DbOrTx,
  args: {
    planId: string;
    hetznerProjectId: string;
    actions: { id: number; command: string }[];
    // The bundle step that started the actions.
    stepPosition?: number;
    now?: Date;
  },
) {
  if (args.actions.length === 0) return;
  const now = args.now ?? new Date();
  await db
    .insert(OperationAction)
    .values(
      args.actions.map((action) => ({
        planId: args.planId,
        hetznerProjectId: args.hetznerProjectId,
        hetznerActionId: action.id,
        stepPosition: args.stepPosition ?? null,
        command: action.command,
        startedAt: now,
        nextPollAt: new Date(now.getTime() + nextPollDelayMs(0)),
      })),
    )
    .onConflictDoNothing();
}

// Stores the latest state of actions. Running actions get their next poll time.
export async function applyActionUpdates(
  db: DbOrTx,
  hetznerProjectId: string,
  updates: ActionUpdate[],
  now = new Date(),
) {
  for (const update of updates) {
    const [action] = await db
      .select({ pollCount: OperationAction.pollCount })
      .from(OperationAction)
      .where(
        and(
          eq(OperationAction.hetznerProjectId, hetznerProjectId),
          eq(OperationAction.hetznerActionId, update.hetznerActionId),
        ),
      );
    if (!action) continue;
    const pollCount = action.pollCount + 1;
    const running = update.status === "running";
    await db
      .update(OperationAction)
      .set({
        status: update.status,
        progress: Math.max(0, Math.min(100, Math.round(update.progress))),
        error: update.error,
        startedAt: update.startedAt ?? undefined,
        finishedAt: running ? null : (update.finishedAt ?? now),
        pollCount,
        nextPollAt: running
          ? new Date(now.getTime() + nextPollDelayMs(pollCount))
          : null,
      })
      .where(
        and(
          eq(OperationAction.hetznerProjectId, hetznerProjectId),
          eq(OperationAction.hetznerActionId, update.hetznerActionId),
        ),
      );
  }
}

// Polls every running action that is due, batched per Hetzner project. Returns the number of actions polled.
export async function pollPendingActions(
  db: DbOrTx,
  source: ActionSource,
  now = new Date(),
) {
  const due = await db
    .select({
      id: OperationAction.id,
      hetznerProjectId: OperationAction.hetznerProjectId,
      hetznerActionId: OperationAction.hetznerActionId,
      pollCount: OperationAction.pollCount,
    })
    .from(OperationAction)
    .where(
      and(
        eq(OperationAction.status, "running"),
        or(
          isNull(OperationAction.nextPollAt),
          lte(OperationAction.nextPollAt, now),
        ),
      ),
    );

  const byProject = new Map<string, typeof due>();
  for (const action of due) {
    const list = byProject.get(action.hetznerProjectId) ?? [];
    list.push(action);
    byProject.set(action.hetznerProjectId, list);
  }
  for (const [projectId, actions] of byProject) {
    for (let start = 0; start < actions.length; start += IDS_PER_REQUEST) {
      const batch = actions.slice(start, start + IDS_PER_REQUEST);
      try {
        const updates = await source(
          projectId,
          batch.map((action) => action.hetznerActionId),
        );
        await applyActionUpdates(db, projectId, updates, now);
        const answered = new Set(updates.map((u) => u.hetznerActionId));
        await postpone(
          db,
          batch.filter((action) => !answered.has(action.hetznerActionId)),
          now,
        );
      } catch (error) {
        console.error(
          `Polling Hetzner actions failed for project ${projectId}`,
          error,
        );
        await postpone(db, batch, now);
      }
    }
  }
  return due.length;
}

// Backs off actions that got no answer, so one failing project does not poll in a tight loop.
async function postpone(
  db: DbOrTx,
  actions: { id: string; pollCount: number }[],
  now: Date,
) {
  for (const action of actions) {
    const pollCount = action.pollCount + 1;
    await db
      .update(OperationAction)
      .set({
        pollCount,
        nextPollAt: new Date(now.getTime() + nextPollDelayMs(pollCount)),
      })
      .where(
        and(
          eq(OperationAction.id, action.id),
          eq(OperationAction.status, "running"),
        ),
      );
  }
}
