import type { BillingRule } from "~/features/billing/billing";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { ruledMs } from "~/features/billing/billing";
import { saveFixRule } from "~/features/billing/server/service";
import { entry } from "~/features/entries/server/schema";
import {
  listEntries,
  MAX_ENTRY_MS,
  recordChange,
  snapshotOf,
} from "~/features/entries/server/service";

export type FixChange = {
  entryId: string;
  description: string;
  projectId: string | null;
  startedAt: Date;
  endedAt: Date;
  newEndedAt: Date;
  addedMs: number;
  // The longer entry runs into the person's next entry. Clean up will list both as overlapping.
  overlapsNext: boolean;
};

export type FixPlan = {
  changes: FixChange[];
  addedMs: number;
  // Entries the rule would change, but a lock keeps them as they are.
  locked: number;
};

// What "Fix times" changes in the actor's own finished entries that start in [from, to). Ends move later, starts stay.
export async function planFix(
  db: DbOrTx,
  actor: Actor,
  input: { from: Date; to: Date; rule: BillingRule },
): Promise<FixPlan> {
  const entries = await listEntries(db, actor, {
    from: input.from,
    to: input.to,
  });
  const sorted = [...entries].sort(
    (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
  );
  const changes: FixChange[] = [];
  let locked = 0;
  sorted.forEach((item, index) => {
    if (!item.endedAt) return;
    const ms = item.endedAt.getTime() - item.startedAt.getTime();
    const fixed = ruledMs(ms, input.rule);
    if (fixed <= ms || fixed > MAX_ENTRY_MS) return;
    if (item.locked) {
      locked += 1;
      return;
    }
    const newEndedAt = new Date(item.startedAt.getTime() + fixed);
    const next = sorted[index + 1];
    changes.push({
      entryId: item.id,
      description: item.description,
      projectId: item.projectId,
      startedAt: item.startedAt,
      endedAt: item.endedAt,
      newEndedAt,
      addedMs: fixed - ms,
      overlapsNext: Boolean(
        next && next.startedAt >= item.endedAt && next.startedAt < newEndedAt,
      ),
    });
  });
  return {
    changes,
    addedMs: changes.reduce((sum, item) => sum + item.addedMs, 0),
    locked,
  };
}

// Applies the plan, logs every change for admins and questions, and keeps the rule for next time.
export async function applyFix(
  db: DbOrTx,
  actor: Actor,
  input: { from: Date; to: Date; rule: BillingRule },
) {
  return db.transaction(async (tx) => {
    const plan = await planFix(tx, actor, input);
    for (const change of plan.changes) {
      const before = snapshotOf(change);
      await tx
        .update(entry)
        .set({
          endedAt: change.newEndedAt,
          checkedAt: null,
          updatedAt: new Date(),
          updatedBy: actor.userId,
        })
        .where(eq(entry.id, change.entryId));
      await recordChange(tx, actor, {
        entryId: change.entryId,
        ownerId: actor.userId,
        kind: "updated",
        before,
        after: { ...before, endedAt: change.newEndedAt.toISOString() },
      });
    }
    await saveFixRule(tx, actor, input.rule);
    return { changed: plan.changes.length, addedMs: plan.addedMs };
  });
}
