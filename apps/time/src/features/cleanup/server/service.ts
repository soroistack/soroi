import type { ProblemKind } from "~/features/cleanup/problems";
import type { EntryRow } from "~/features/entries/server/service";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, gte, isNull, lt, or } from "drizzle-orm";
import { findProblems } from "~/features/cleanup/problems";
import { entry } from "~/features/entries/server/schema";
import { selectEntries } from "~/features/entries/server/service";
import { periodBounds } from "~/features/locks/server/service";

export type CleanupItem = EntryRow & {
  kinds: ProblemKind[];
  overlapsWith: string[];
};

// Entries in the period that look wrong. Locked entries and entries an admin checked are left out,
// but they still count when another entry overlaps them.
export async function cleanupList(
  db: DbOrTx,
  actor: Actor,
  input: { from: string; to: string; userId?: string },
): Promise<CleanupItem[]> {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can see the clean-up list.",
    });
  }
  const { startsAt, endsAt } = periodBounds(
    input.from,
    input.to,
    actor.timeZone,
  );
  const rows = (await selectEntries(db).where(
    and(
      eq(entry.workspaceId, actor.workspaceId),
      input.userId ? eq(entry.userId, input.userId) : undefined,
      or(
        and(gte(entry.startedAt, startsAt), lt(entry.startedAt, endsAt)),
        isNull(entry.endedAt),
      ),
    ),
  )) as EntryRow[];
  const problems = findProblems(rows, new Date());
  return rows
    .filter((row) => !row.locked && !row.checked && problems.has(row.id))
    .map((row) => ({ ...row, ...problems.get(row.id)! }))
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
}
