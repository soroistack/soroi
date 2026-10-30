import type { PricedInterval } from "~/features/billing/server/accrual";
import type { QuoteLine } from "~/features/billing/server/quote";
import type { DbOrTx } from "~/platform/db";
import { and, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import {
  monthToDateOf,
  projectedMonthOf,
  startOfMonthUtc,
  startOfNextMonthUtc,
} from "~/features/billing/server/accrual";
import { netOfSelling } from "~/features/billing/server/margin";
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
  // The markup in the line's prices. With it, the interval also stores Hetzner's net price.
  markupBasisPoints?: number;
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
      ...(input.markupBasisPoints === undefined
        ? {}
        : {
            netHourlyMillicents: netOfSelling(
              input.line.hourlyMillicents,
              input.markupBasisPoints,
            ),
            netMonthlyCents: netOfSelling(
              input.line.monthlyCents,
              input.markupBasisPoints,
            ),
          }),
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

// Billing keys a cloud resource can own. A server also owns its backup line and its fallback IP lines.
export function usageRefsOfResource(resource: {
  projectId: string;
  kind: string;
  hetznerId: string;
}) {
  const kinds =
    resource.kind === "server"
      ? ["server", "server_backup", "server_ipv4", "server_ipv6"]
      : [resource.kind];
  return kinds.map(
    (kind) => `${resource.projectId}:${kind}:${resource.hetznerId}`,
  );
}

// Stops billing for resources that disappeared from Hetzner outside Orbit (found by the mirror sync).
export async function closeUsageForGoneResources(
  db: DbOrTx,
  input: {
    projectId: string;
    kind: string;
    hetznerIds: string[];
    at: Date;
  },
) {
  const refs = input.hetznerIds.flatMap((hetznerId) =>
    usageRefsOfResource({ ...input, hetznerId }),
  );
  if (refs.length === 0) return [];
  return db
    .update(UsageInterval)
    .set({ endedAt: input.at })
    .where(
      and(
        inArray(UsageInterval.resourceRef, refs),
        isNull(UsageInterval.endedAt),
      ),
    )
    .returning(intervalColumns);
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
