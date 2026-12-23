import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { addDays, isDate, startOfDay } from "~/features/clock/zone";
import { lock } from "~/features/locks/server/schema";
import { client, project } from "~/features/projects/server/schema";

export type LockRow = {
  id: string;
  clientId: string | null;
  clientName: string | null;
  startDate: string;
  endDate: string;
  note: string;
  lockedBy: string;
  lockedAt: Date;
};

function requireAdmin(actor: Actor) {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can lock periods.",
    });
  }
}

export function periodBounds(from: string, to: string, timeZone: string) {
  if (!isDate(from) || !isDate(to) || to < from) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The period needs a start date on or before its end date.",
    });
  }
  return {
    startsAt: startOfDay(from, timeZone),
    endsAt: startOfDay(addDays(to, 1), timeZone),
  };
}

// True when one of the states falls in a locked period: the start is inside it and the lock covers the
// entry's client, or the lock covers every client.
export async function isLocked(
  db: DbOrTx,
  workspaceId: string,
  states: { startedAt: Date; projectId: string | null }[],
) {
  for (const state of states) {
    const [row] = await db
      .select({ id: lock.id })
      .from(lock)
      .where(
        and(
          eq(lock.workspaceId, workspaceId),
          sql`${lock.startsAt} <= ${state.startedAt.toISOString()}::timestamptz`,
          sql`${lock.endsAt} > ${state.startedAt.toISOString()}::timestamptz`,
          state.projectId
            ? sql`(${lock.clientId} is null or ${lock.clientId} = (select ${project.clientId} from ${project} where ${project.id} = ${state.projectId}))`
            : sql`${lock.clientId} is null`,
        ),
      )
      .limit(1);
    if (row) return true;
  }
  return false;
}

export async function assertUnlocked(
  db: DbOrTx,
  workspaceId: string,
  states: { startedAt: Date; projectId: string | null }[],
) {
  if (await isLocked(db, workspaceId, states)) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "This period is locked because it was invoiced. Ask an admin to unlock it.",
    });
  }
}

export function listLocks(db: DbOrTx, actor: Actor): Promise<LockRow[]> {
  return db
    .select({
      id: lock.id,
      clientId: lock.clientId,
      clientName: client.name,
      startDate: lock.startDate,
      endDate: lock.endDate,
      note: lock.note,
      lockedBy: lock.lockedBy,
      lockedAt: lock.lockedAt,
    })
    .from(lock)
    .leftJoin(client, eq(client.id, lock.clientId))
    .where(eq(lock.workspaceId, actor.workspaceId))
    .orderBy(desc(lock.startDate), desc(lock.lockedAt));
}

export async function createLock(
  db: DbOrTx,
  actor: Actor,
  input: {
    clientId: string | null;
    from: string;
    to: string;
    note?: string;
  },
) {
  requireAdmin(actor);
  if (input.clientId) {
    const [row] = await db
      .select({ id: client.id })
      .from(client)
      .where(
        and(
          eq(client.id, input.clientId),
          eq(client.workspaceId, actor.workspaceId),
        ),
      );
    if (!row) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Client not found." });
    }
  }
  const bounds = periodBounds(input.from, input.to, actor.timeZone);
  const [row] = await db
    .insert(lock)
    .values({
      workspaceId: actor.workspaceId,
      clientId: input.clientId,
      startDate: input.from,
      endDate: input.to,
      ...bounds,
      note: input.note ?? "",
      lockedBy: actor.userId,
    })
    .returning({ id: lock.id });
  return row!;
}

export async function removeLock(db: DbOrTx, actor: Actor, lockId: string) {
  requireAdmin(actor);
  const rows = await db
    .delete(lock)
    .where(and(eq(lock.id, lockId), eq(lock.workspaceId, actor.workspaceId)))
    .returning({ id: lock.id });
  if (!rows.length) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Lock not found." });
  }
  return { ok: true as const };
}
