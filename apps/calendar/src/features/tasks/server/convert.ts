import type { NotesPlan } from "@soroi/suite/notes-plan";
import type { Actor } from "~/features/calendars/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { localTime, zoned } from "~/features/events/event-form";
import {
  createEvent,
  deleteEvent,
  getEvent,
} from "~/features/events/server/service";
import {
  createNotesTask,
  setNotesPlan,
} from "~/features/tasks/server/notes-tasks";
import { addDays, keyIn, keyOfUtc, utcOfKey } from "~/features/views/days";

const HOUR_MS = 3_600_000;

/**
 * Turns a single event into an open task in Soroi Notes, with the same days and times. The place and
 * the notes become the page text. Without a workspace the task goes to the person's first one.
 */
export async function eventToTask(
  db: DbOrTx,
  actor: Actor,
  input: { eventId: string; workspaceId?: string; timeZone: string },
) {
  return db.transaction(async (tx) => {
    const found = await getEvent(tx, actor, input.eventId);
    if (found.repeat !== "none" || found.kind === "birthday") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Only a single event can become a task.",
      });
    }
    const when = found.allDay
      ? {
          date: keyOfUtc(found.startsAt),
          time: null,
          endDate: addDays(keyOfUtc(found.endsAt), -1),
          endTime: null,
        }
      : {
          date: keyIn(found.startsAt, input.timeZone),
          time: localTime(found.startsAt, input.timeZone),
          endDate: keyIn(found.endsAt, input.timeZone),
          endTime: localTime(found.endsAt, input.timeZone),
        };
    const workspaceId = input.workspaceId ?? (await firstWorkspace(tx, actor));
    const text = [found.location, found.notes]
      .filter((part) => part.trim())
      .join("\n");
    const task = await createNotesTask(tx, actor, {
      workspaceId,
      title: found.title,
      when,
      text,
    });
    await deleteEvent(tx, actor, found.id);
    return task;
  });
}

/**
 * Turns a dated Notes page into a single event with the same days and times. A task without an end
 * time lasts an hour. The page stays in Notes without its date, so nothing written on it is lost.
 */
export async function taskToEvent(
  db: DbOrTx,
  actor: Actor,
  input: { pageId: string; calendarId: string; timeZone: string },
) {
  return db.transaction(async (tx) => {
    const result = await tx.execute<{ title: string; plan: NotesPlan | null }>(
      sql`select title, plan from notes.page
        where id = ${input.pageId}
          and workspace_id in (select workspace_id from auth.members where user_id = ${actor.userId})`,
    );
    const page = result.rows[0];
    const when = page?.plan?.when;
    if (!page || !when) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Task not found." });
    }
    const timed = when.time
      ? {
          allDay: false,
          startsAt: zoned(when.date, when.time, input.timeZone),
          endsAt: when.endTime
            ? zoned(when.endDate ?? when.date, when.endTime, input.timeZone)
            : new Date(
                zoned(when.date, when.time, input.timeZone).getTime() + HOUR_MS,
              ),
        }
      : {
          allDay: true,
          startsAt: utcOfKey(when.date),
          endsAt: utcOfKey(addDays(when.endDate ?? when.date, 1)),
        };
    const created = await createEvent(tx, actor, {
      calendarId: input.calendarId,
      kind: "event",
      birthYearKnown: false,
      title: page.title.trim() || "Untitled",
      ...timed,
      repeat: "none",
      repeatUntil: null,
      location: "",
      notes: "",
    });
    await setNotesPlan(tx, actor, input.pageId, { when: null, done: null });
    return { eventId: created.id };
  });
}

async function firstWorkspace(db: DbOrTx, actor: Actor) {
  const result = await db.execute<{ workspace_id: string }>(
    sql`select workspace_id from auth.members where user_id = ${actor.userId}
      order by created_at limit 1`,
  );
  const first = result.rows[0];
  if (!first) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Workspace not found." });
  }
  return first.workspace_id;
}
