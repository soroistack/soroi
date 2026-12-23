import type { Stored } from "@soroi/encryption";
import type { NotesPlan } from "@soroi/suite/notes-plan";
import type { Actor } from "~/features/calendars/server/service";
import type { DbOrTx } from "~/platform/db";
import { openJson, openText } from "@soroi/encryption";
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
  personalWorkspace,
  setNotesPlan,
} from "~/features/tasks/server/notes-tasks";
import { addDays, keyIn, keyOfUtc, utcOfKey } from "~/features/views/days";
import { keys } from "~/platform/encryption";

const HOUR_MS = 3_600_000;

type DocNode = { type: string; content?: DocNode[] };

// Text nodes, images and lists make a page worth keeping. Empty paragraphs do not.
const isWritten = (node: DocNode): boolean =>
  (node.type !== "doc" && node.type !== "paragraph") ||
  (node.content ?? []).some(isWritten);

/**
 * Turns a single event into an open task in Soroi Notes, with the same days and times. The place and
 * the notes become the page text. The task goes to the person's own workspace, like every task Calendar adds.
 */
export async function eventToTask(
  db: DbOrTx,
  actor: Actor,
  input: { eventId: string; timeZone: string },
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
    const workspaceId = await personalWorkspace(tx, actor);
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
 * time lasts an hour. An empty page goes. A page with text stays in Notes without its date.
 */
export async function taskToEvent(
  db: DbOrTx,
  actor: Actor,
  input: { pageId: string; calendarId: string; timeZone: string },
) {
  return db.transaction(async (tx) => {
    // The lock keeps text written in Notes meanwhile: the page is deleted below when it is empty.
    const result = await tx.execute<{
      title: Stored<string>;
      doc: Stored<DocNode>;
      plan: NotesPlan | null;
    }>(
      sql`select title, doc, plan from notes.page
        where id = ${input.pageId}
          and workspace_id in (select workspace_id from auth.members where user_id = ${actor.userId})
        for no key update`,
    );
    const page = result.rows[0];
    const when = page?.plan?.when;
    if (!page || !when) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Task not found." });
    }
    const { pageId } = input;
    const title = openText(keys, "notes.page.title", pageId, page.title);
    const doc = openJson(keys, "notes.page.doc", pageId, page.doc);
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
      title: title.trim() || "Untitled",
      ...timed,
      repeat: "none",
      repeatUntil: null,
      location: "",
      notes: "",
    });
    if (isWritten(doc)) {
      await setNotesPlan(tx, actor, pageId, { when: null, done: null });
    } else {
      await tx.execute(sql`delete from notes.page where id = ${pageId}`);
    }
    return { eventId: created.id };
  });
}
