import type { PricedInterval } from "~/features/billing/server/accrual";
import type { QuoteLine } from "~/features/billing/server/quote";
import type { DbOrTx } from "~/platform/db";
import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import {
  monthToDateOf,
  projectedMonthOf,
  startOfMonthUtc,
  startOfNextMonthUtc,
} from "~/features/billing/server/accrual";
import { UsageInterval } from "~/features/billing/server/schema";

export type UsageLine = Pick<
  QuoteLine,
  "kind" | "label" | "quantity" | "hourlyMillicents" | "monthlyCents"
>;

export interface OpenUsageInput {
  workspaceId: string;
  // Unique per resource, e.g. "<hetznerProjectId>:server:<hetznerId>".
  resourceRef: string;
  line: UsageLine;
  at?: Date;
}

const intervalColumns = {
  id: UsageInterval.id,
  workspaceId: UsageInterval.workspaceId,
  resourceRef: UsageInterval.resourceRef,
  kind: UsageInterval.kind,
  label: UsageInterval.label,
  quantity: UsageInterval.quantity,
  hourlyMillicents: UsageInterval.hourlyMillicents,
  monthlyCents: UsageInterval.monthlyCents,
  startedAt: UsageInterval.startedAt,
  endedAt: UsageInterval.endedAt,
};

async function findOpen(db: DbOrTx, resourceRef: string) {
  const [row] = await db
    .select(intervalColumns)
    .from(UsageInterval)
    .where(
      and(
        eq(UsageInterval.resourceRef, resourceRef),
        isNull(UsageInterval.endedAt),
      ),
    );
  return row ?? null;
}

// Starts billing a resource. Calling it again for a resource that is already open returns the open interval.
export async function openUsage(db: DbOrTx, input: OpenUsageInput) {
  const [inserted] = await db
    .insert(UsageInterval)
    .values({
      workspaceId: input.workspaceId,
      resourceRef: input.resourceRef,
      kind: input.line.kind,
      label: input.line.label,
      quantity: input.line.quantity,
      hourlyMillicents: input.line.hourlyMillicents,
      monthlyCents: input.line.monthlyCents,
      startedAt: input.at ?? new Date(),
    })
    .onConflictDoNothing({
      target: UsageInterval.resourceRef,
      where: sql`${UsageInterval.endedAt} is null`,
    })
    .returning(intervalColumns);
  if (inserted) return inserted;
  const open = await findOpen(db, input.resourceRef);
  if (!open || open.workspaceId !== input.workspaceId) {
    throw new Error(
      `Usage for ${input.resourceRef} is open in another workspace.`,
    );
  }
  return open;
}

// Stops billing a resource. Returns null when it had no open interval.
export async function closeUsage(
  db: DbOrTx,
  input: { workspaceId: string; resourceRef: string; at?: Date },
) {
  const [closed] = await db
    .update(UsageInterval)
    .set({ endedAt: input.at ?? new Date() })
    .where(
      and(
        eq(UsageInterval.workspaceId, input.workspaceId),
        eq(UsageInterval.resourceRef, input.resourceRef),
        isNull(UsageInterval.endedAt),
      ),
    )
    .returning(intervalColumns);
  return closed ?? null;
}

// Re-prices a resource, e.g. after a resize: closes the open interval and opens one with the new line.
export function changeUsage(db: DbOrTx, input: OpenUsageInput) {
  const at = input.at ?? new Date();
  return db.transaction(async (tx) => {
    await closeUsage(tx, { ...input, at });
    return openUsage(tx, { ...input, at });
  });
}

export function listOpenUsage(db: DbOrTx, workspaceId: string) {
  return db
    .select(intervalColumns)
    .from(UsageInterval)
    .where(
      and(
        eq(UsageInterval.workspaceId, workspaceId),
        isNull(UsageInterval.endedAt),
      ),
    );
}

// Intervals that overlap the calendar month that contains `at`.
export function listMonthUsage(
  db: DbOrTx,
  workspaceId: string,
  at: Date,
): Promise<PricedInterval[]> {
  return db
    .select(intervalColumns)
    .from(UsageInterval)
    .where(
      and(
        eq(UsageInterval.workspaceId, workspaceId),
        lt(UsageInterval.startedAt, startOfNextMonthUtc(at)),
        or(
          isNull(UsageInterval.endedAt),
          gt(UsageInterval.endedAt, startOfMonthUtc(at)),
        ),
      ),
    );
}

export async function monthToDate(
  db: DbOrTx,
  workspaceId: string,
  now = new Date(),
) {
  return monthToDateOf(await listMonthUsage(db, workspaceId, now), now);
}

export async function projectedMonth(
  db: DbOrTx,
  workspaceId: string,
  now = new Date(),
) {
  return projectedMonthOf(await listMonthUsage(db, workspaceId, now), now);
}
