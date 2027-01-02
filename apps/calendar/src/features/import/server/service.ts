import type { z } from "zod/v4";
import type { Actor } from "~/features/calendars/server/service";
import type {
  knownEventsInput,
  runImportInput,
} from "~/features/import/import-input";
import type { KnownEvent } from "~/features/import/plan-events";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import {
  requireCalendar,
  visibleCalendars,
} from "~/features/calendars/server/service";
import { event } from "~/features/events/server/schema";
import { checkFields } from "~/features/events/server/service";

const edited = sql<boolean>`${event.updatedAt} > ${event.importedAt}`;

// Finds what the person imported, in every calendar they can change, so a moved event is found too.
// Two people can have the same meeting: what somebody else imported counts only in the target.
async function importedEvents(
  db: DbOrTx,
  actor: Actor,
  calendarId: string,
  importIds: string[],
) {
  const calendars = (await visibleCalendars(db, actor))
    .filter((row) => row.role !== "view" && !row.feed)
    .map((row) => row.id);
  if (calendars.length === 0 || importIds.length === 0) return [];
  return db
    .select({
      id: event.id,
      calendarId: event.calendarId,
      importId: sql<string>`${event.importId}`,
      edited,
    })
    .from(event)
    .where(
      and(
        inArray(event.calendarId, calendars),
        inArray(event.importId, importIds),
        or(eq(event.createdBy, actor.userId), eq(event.calendarId, calendarId)),
      ),
    )
    .orderBy(sql`${event.calendarId} = ${calendarId}`);
}

export async function knownEvents(
  db: DbOrTx,
  actor: Actor,
  { calendarId, importIds }: z.infer<typeof knownEventsInput>,
): Promise<KnownEvent[]> {
  const rows = await importedEvents(db, actor, calendarId, importIds);
  return rows.map((row) => ({ importId: row.importId, edited: row.edited }));
}

/** Adds or updates one batch. Returns the ids of events it left alone, because someone changed them here. */
export async function importEvents(
  db: DbOrTx,
  actor: Actor,
  { calendarId, events }: z.infer<typeof runImportInput>,
): Promise<string[]> {
  await requireCalendar(db, actor, calendarId, "edit");
  const rows = events.map(({ importId, ...fields }) => ({
    ...checkFields({
      ...fields,
      calendarId,
      kind: "event",
      birthYearKnown: false,
    }),
    importId,
  }));
  return db.transaction(async (tx) => {
    // Two imports of one person at the same time would both see a new event.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`calendar-import:${actor.userId}`}, 0))`,
    );
    const known = new Map(
      (
        await importedEvents(
          tx,
          actor,
          calendarId,
          rows.map((row) => row.importId),
        )
      ).map((row) => [row.importId, row]),
    );
    const now = new Date();
    const stamps = { updatedBy: actor.userId, updatedAt: now, importedAt: now };
    const added = rows.filter((row) => !known.has(row.importId));
    if (added.length > 0)
      await tx
        .insert(event)
        .values(
          added.map((row) => ({ ...row, ...stamps, createdBy: actor.userId })),
        );
    const left: string[] = [];
    for (const row of rows) {
      const old = known.get(row.importId);
      if (!old) continue;
      const [saved] = await tx
        .update(event)
        .set({ ...row, ...stamps, calendarId: old.calendarId })
        .where(
          and(
            eq(event.id, old.id),
            sql`${event.updatedAt} <= ${event.importedAt}`,
          ),
        )
        .returning({ id: event.id });
      if (!saved) left.push(row.importId);
    }
    return left;
  });
}
