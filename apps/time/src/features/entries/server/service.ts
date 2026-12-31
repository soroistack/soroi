import type { EntrySnapshot } from "~/features/entries/server/schema";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import { entry, entryChange } from "~/features/entries/server/schema";
import { lockedSqlFor } from "~/features/locks/server/locked-sql";
import { assertUnlocked } from "~/features/locks/server/service";
import { project } from "~/features/projects/server/schema";
import { question } from "~/features/questions/server/schema";

export type EntryRow = {
  id: string;
  userId: string;
  projectId: string | null;
  description: string;
  startedAt: Date;
  endedAt: Date | null;
  checked: boolean;
  locked: boolean;
};

export type EntryInput = {
  projectId?: string | null;
  description?: string;
  startedAt?: Date;
  endedAt?: Date | null;
};

// A longer entry is almost always a timer someone forgot.
export const MAX_ENTRY_MS = 7 * 24 * 3600_000;

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Entry not found." });
const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

export const entryColumns = {
  id: entry.id,
  userId: entry.userId,
  projectId: entry.projectId,
  description: entry.description,
  startedAt: entry.startedAt,
  endedAt: entry.endedAt,
  checked: sql<boolean>`${entry.checkedAt} is not null`,
  locked: lockedSqlFor(),
};

export function selectEntries(db: DbOrTx) {
  return db
    .select(entryColumns)
    .from(entry)
    .leftJoin(project, eq(project.id, entry.projectId));
}

export function snapshotOf(row: {
  projectId: string | null;
  description: string;
  startedAt: Date;
  endedAt: Date | null;
}): EntrySnapshot {
  return {
    projectId: row.projectId,
    description: row.description,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
  };
}

function canEdit(actor: Actor, ownerId: string) {
  return ownerId === actor.userId || actor.isAdmin;
}

function assertCanSee(actor: Actor, ownerId: string) {
  if (!canEdit(actor, ownerId)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can see other people's hours.",
    });
  }
}

async function requireEntry(db: DbOrTx, actor: Actor, entryId: string) {
  const [row] = await db
    .select()
    .from(entry)
    .where(
      and(eq(entry.id, entryId), eq(entry.workspaceId, actor.workspaceId)),
    );
  if (!row || !canEdit(actor, row.userId)) throw notFound();
  return row;
}

async function assertProject(
  db: DbOrTx,
  actor: Actor,
  projectId: string | null | undefined,
) {
  if (!projectId) return;
  const [row] = await db
    .select({ archivedAt: project.archivedAt })
    .from(project)
    .where(
      and(
        eq(project.id, projectId),
        eq(project.workspaceId, actor.workspaceId),
      ),
    );
  if (!row) throw badRequest("Project not found.");
  if (row.archivedAt) throw badRequest("This project is archived.");
}

function checkTimes(startedAt: Date, endedAt: Date | null) {
  if (Number.isNaN(startedAt.getTime())) throw badRequest("Pick a start time.");
  if (!endedAt) return;
  if (Number.isNaN(endedAt.getTime())) throw badRequest("Pick an end time.");
  if (endedAt < startedAt) throw badRequest("The end is before the start.");
  if (endedAt.getTime() - startedAt.getTime() > MAX_ENTRY_MS) {
    throw badRequest("An entry can be at most 7 days long.");
  }
}

export async function recordChange(
  db: DbOrTx,
  actor: Actor,
  change: {
    entryId: string;
    ownerId: string;
    kind: "created" | "updated" | "deleted";
    before: EntrySnapshot | null;
    after: EntrySnapshot | null;
  },
) {
  await db.insert(entryChange).values({
    workspaceId: actor.workspaceId,
    actorId: actor.userId,
    ...change,
  });
  // Open questions about this entry, or about a period it is in, get a notice for the other side.
  const starts = [change.before?.startedAt, change.after?.startedAt].filter(
    (value): value is string => Boolean(value),
  );
  await db
    .update(question)
    .set({ activityAt: new Date(), activityBy: actor.userId })
    .where(
      and(
        eq(question.workspaceId, actor.workspaceId),
        eq(question.status, "open"),
        or(
          eq(question.entryId, change.entryId),
          ...starts.map(
            (at) =>
              sql`${question.personId} = ${change.ownerId} and ${question.startsAt} <= ${at}::timestamptz and ${question.endsAt} > ${at}::timestamptz`,
          ),
        ),
      ),
    );
}

export async function getEntry(db: DbOrTx, actor: Actor, entryId: string) {
  const [row] = await selectEntries(db).where(
    and(eq(entry.id, entryId), eq(entry.workspaceId, actor.workspaceId)),
  );
  if (!row || !canEdit(actor, row.userId)) throw notFound();
  return row as EntryRow;
}

// Entries that start in [from, to), newest first. The person's running timer is in the list when it starts there.
export async function listEntries(
  db: DbOrTx,
  actor: Actor,
  input: { userId?: string; from: Date; to: Date },
): Promise<EntryRow[]> {
  const userId = input.userId ?? actor.userId;
  assertCanSee(actor, userId);
  const rows = await selectEntries(db)
    .where(
      and(
        eq(entry.workspaceId, actor.workspaceId),
        eq(entry.userId, userId),
        gte(entry.startedAt, input.from),
        lt(entry.startedAt, input.to),
      ),
    )
    .orderBy(desc(entry.startedAt));
  return rows as EntryRow[];
}

export async function runningEntry(
  db: DbOrTx,
  actor: Actor,
): Promise<EntryRow | null> {
  const [row] = await selectEntries(db).where(
    and(
      eq(entry.workspaceId, actor.workspaceId),
      eq(entry.userId, actor.userId),
      isNull(entry.endedAt),
    ),
  );
  return (row as EntryRow | undefined) ?? null;
}

// The last few different things the person worked on, for one-click restarts.
export async function recentWork(db: DbOrTx, actor: Actor, limit = 8) {
  const rows = await db.execute<{
    description: string;
    project_id: string | null;
  }>(sql`
    select description, project_id from (
      select distinct on (description, project_id) description, project_id, started_at
      from ${entry}
      where workspace_id = ${actor.workspaceId} and user_id = ${actor.userId}
        and (description <> '' or project_id is not null)
        and started_at > now() - interval '60 days'
      order by description, project_id, started_at desc
    ) recent
    order by started_at desc
    limit ${limit}`);
  return rows.rows.map((row) => ({
    description: row.description,
    projectId: row.project_id,
  }));
}

async function stopRunning(
  db: DbOrTx,
  actor: Actor,
  at: Date,
  entryId?: string,
) {
  const [running] = await db
    .select()
    .from(entry)
    .where(
      and(
        eq(entry.workspaceId, actor.workspaceId),
        eq(entry.userId, actor.userId),
        isNull(entry.endedAt),
        entryId ? eq(entry.id, entryId) : undefined,
      ),
    )
    .for("update");
  if (!running) return null;
  const endedAt = at < running.startedAt ? running.startedAt : at;
  await db
    .update(entry)
    .set({
      endedAt,
      checkedAt: null,
      updatedAt: new Date(),
      updatedBy: actor.userId,
    })
    .where(eq(entry.id, running.id));
  await recordChange(db, actor, {
    entryId: running.id,
    ownerId: running.userId,
    kind: "updated",
    before: snapshotOf(running),
    after: snapshotOf({ ...running, endedAt }),
  });
  return running.id;
}

// Starts a timer. A timer that runs stops first, so one person never has two.
// The phone app sends its own id and the time of the tap, so an offline start syncs later.
// When the running timer started after that time, the late start becomes a finished entry up to it.
export async function startTimer(
  db: DbOrTx,
  actor: Actor,
  input: {
    description?: string;
    projectId?: string | null;
    id?: string;
    at?: Date;
  },
) {
  const now = new Date();
  const at = input.at && input.at < now ? input.at : now;
  const projectId = input.projectId ?? null;
  await assertProject(db, actor, projectId);
  await assertUnlocked(db, actor.workspaceId, [{ startedAt: at, projectId }]);
  const id = await db.transaction(async (tx) => {
    const [running] = await tx
      .select({ startedAt: entry.startedAt })
      .from(entry)
      .where(
        and(
          eq(entry.workspaceId, actor.workspaceId),
          eq(entry.userId, actor.userId),
          isNull(entry.endedAt),
        ),
      )
      .for("update");
    const later = running && running.startedAt > at ? running.startedAt : null;
    if (!later) await stopRunning(tx, actor, at);
    const [row] = await tx
      .insert(entry)
      .values({
        ...(input.id ? { id: input.id } : {}),
        workspaceId: actor.workspaceId,
        userId: actor.userId,
        projectId,
        description: input.description?.trim() ?? "",
        startedAt: at,
        endedAt: later,
        updatedBy: actor.userId,
      })
      .returning();
    await recordChange(tx, actor, {
      entryId: row!.id,
      ownerId: actor.userId,
      kind: "created",
      before: null,
      after: snapshotOf(row!),
    });
    return row!.id;
  });
  return getEntry(db, actor, id);
}

// Stops the running timer now, or at the time of the tap. With an id it stops only that entry,
// so a late offline stop never ends a timer started somewhere else.
export async function stopTimer(
  db: DbOrTx,
  actor: Actor,
  input: { id?: string; at?: Date } = {},
) {
  const now = new Date();
  const at = input.at && input.at < now ? input.at : now;
  const id = await db.transaction((tx) => stopRunning(tx, actor, at, input.id));
  return id ? getEntry(db, actor, id) : null;
}

export async function createEntry(
  db: DbOrTx,
  actor: Actor,
  input: {
    id?: string;
    userId?: string;
    projectId?: string | null;
    description?: string;
    startedAt: Date;
    endedAt: Date;
  },
) {
  const userId = input.userId ?? actor.userId;
  assertCanSee(actor, userId);
  const projectId = input.projectId ?? null;
  checkTimes(input.startedAt, input.endedAt);
  await assertProject(db, actor, projectId);
  await assertUnlocked(db, actor.workspaceId, [
    { startedAt: input.startedAt, projectId },
  ]);
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(entry)
      .values({
        ...(input.id ? { id: input.id } : {}),
        workspaceId: actor.workspaceId,
        userId,
        projectId,
        description: input.description?.trim() ?? "",
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        updatedBy: actor.userId,
      })
      .onConflictDoNothing({ target: entry.id })
      .returning();
    if (!row) return null;
    await recordChange(tx, actor, {
      entryId: row.id,
      ownerId: userId,
      kind: "created",
      before: null,
      after: snapshotOf(row),
    });
    return row.id;
  });
  return getEntry(db, actor, id ?? input.id!);
}

export async function updateEntry(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
  input: EntryInput,
) {
  const current = await requireEntry(db, actor, entryId);
  const next = {
    projectId:
      input.projectId === undefined ? current.projectId : input.projectId,
    description:
      input.description === undefined
        ? current.description
        : input.description.trim(),
    startedAt: input.startedAt ?? current.startedAt,
    endedAt: input.endedAt === undefined ? current.endedAt : input.endedAt,
  };
  if (current.endedAt && !next.endedAt) {
    throw badRequest("A finished entry needs an end time.");
  }
  checkTimes(next.startedAt, next.endedAt);
  if (next.projectId !== current.projectId) {
    await assertProject(db, actor, next.projectId);
  }
  await assertUnlocked(db, actor.workspaceId, [
    { startedAt: current.startedAt, projectId: current.projectId },
    { startedAt: next.startedAt, projectId: next.projectId },
  ]);
  const before = snapshotOf(current);
  const after = snapshotOf(next);
  if (JSON.stringify(before) === JSON.stringify(after)) {
    return getEntry(db, actor, entryId);
  }
  await db.transaction(async (tx) => {
    await tx
      .update(entry)
      .set({
        ...next,
        checkedAt: null,
        updatedAt: new Date(),
        updatedBy: actor.userId,
      })
      .where(eq(entry.id, entryId));
    await recordChange(tx, actor, {
      entryId,
      ownerId: current.userId,
      kind: "updated",
      before,
      after,
    });
  });
  return getEntry(db, actor, entryId);
}

export async function deleteEntry(db: DbOrTx, actor: Actor, entryId: string) {
  const current = await requireEntry(db, actor, entryId);
  await assertUnlocked(db, actor.workspaceId, [current]);
  await db.transaction(async (tx) => {
    await tx.delete(entry).where(eq(entry.id, entryId));
    await recordChange(tx, actor, {
      entryId,
      ownerId: current.userId,
      kind: "deleted",
      before: snapshotOf(current),
      after: null,
    });
  });
  return { ok: true as const };
}

// An admin says a flagged entry is right, so the clean-up list leaves it out.
export async function setChecked(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
  checked: boolean,
) {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can mark entries as checked.",
    });
  }
  await requireEntry(db, actor, entryId);
  await db
    .update(entry)
    .set({ checkedAt: checked ? new Date() : null })
    .where(eq(entry.id, entryId));
  return { ok: true as const };
}

export type ChangeRow = {
  id: string;
  entryId: string;
  actorId: string;
  kind: "created" | "updated" | "deleted";
  before: EntrySnapshot | null;
  after: EntrySnapshot | null;
  at: Date;
};

const changeColumns = {
  id: entryChange.id,
  entryId: entryChange.entryId,
  actorId: entryChange.actorId,
  kind: entryChange.kind,
  before: entryChange.before,
  after: entryChange.after,
  at: entryChange.at,
};

export async function entryHistory(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
): Promise<ChangeRow[]> {
  const rows = await db
    .select({ ...changeColumns, ownerId: entryChange.ownerId })
    .from(entryChange)
    .where(
      and(
        eq(entryChange.entryId, entryId),
        eq(entryChange.workspaceId, actor.workspaceId),
      ),
    )
    .orderBy(asc(entryChange.at));
  if (!rows.length || !canEdit(actor, rows[0]!.ownerId)) throw notFound();
  return rows.map(({ ownerId: _owner, ...row }) => row);
}

// Changes to one person's entries since a moment, for a question's thread.
export async function changesSince(
  db: DbOrTx,
  actor: Actor,
  input: {
    ownerId: string;
    since: Date;
    entryId?: string | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
  },
): Promise<ChangeRow[]> {
  assertCanSee(actor, input.ownerId);
  const inPeriod =
    input.startsAt && input.endsAt
      ? sql`(coalesce(${entryChange.after}->>'startedAt', ${entryChange.before}->>'startedAt'))::timestamptz >= ${input.startsAt.toISOString()}::timestamptz
          and (coalesce(${entryChange.after}->>'startedAt', ${entryChange.before}->>'startedAt'))::timestamptz < ${input.endsAt.toISOString()}::timestamptz`
      : sql`false`;
  return db
    .select(changeColumns)
    .from(entryChange)
    .where(
      and(
        eq(entryChange.workspaceId, actor.workspaceId),
        eq(entryChange.ownerId, input.ownerId),
        gte(entryChange.at, input.since),
        input.entryId ? eq(entryChange.entryId, input.entryId) : inPeriod,
      ),
    )
    .orderBy(asc(entryChange.at)) as Promise<ChangeRow[]>;
}
