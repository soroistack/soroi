import { randomUUID } from "node:crypto";
import type { Stored } from "@soroi/encryption";
import type { NotesPlan } from "@soroi/suite/notes-plan";
import type { SQL } from "drizzle-orm";
import type { Actor } from "~/features/calendars/server/service";
import type { NotesTask, NotesWhen } from "~/features/tasks/plan";
import type { DayKey } from "~/features/views/days";
import type { DbOrTx } from "~/platform/db";
import { sealJson, sealText } from "@soroi/encryption";
import {
  DEFAULT_BACKLOG_DAYS,
  tickedWhen,
  tidyPlan,
} from "@soroi/suite/notes-plan";
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { keys, openTaskTitle } from "~/platform/encryption";

type Row = {
  id: string;
  title: Stored<string>;
  when: NotesWhen;
  done: boolean | null;
};

// A Notes page doc with one paragraph per line, as Notes' editor stores it. No text gives an empty page.
function docOfText(text: string) {
  const lines = text.trim() ? text.trim().split("\n") : [];
  return {
    type: "doc",
    content: lines.map((line) =>
      line
        ? { type: "paragraph", content: [{ type: "text", text: line }] }
        : { type: "paragraph" },
    ),
  };
}

// Postgres codes for a missing table or column: Notes is not migrated yet in this database.
const NOT_READY = new Set(["42P01", "42703", "3F000"]);

// The workspaces of the person, as SQL. Notes pages belong to a workspace, and every member sees them.
const memberOf = (userId: string) =>
  sql`(select workspace_id from auth.members where user_id = ${userId})`;

/**
 * The dated pages of Soroi Notes that touch [start, end), from every workspace of the person. Notes owns
 * the table. Calendar reads it and changes only the plan, with the grants that Notes' release gives.
 * Every member sees and edits every page.
 */
export function notesTasks(
  db: DbOrTx,
  userId: string,
  start: DayKey,
  end: DayKey,
): Promise<NotesTask[]> {
  return datedPages(
    db,
    userId,
    sql`plan->'when'->>'date' < ${end}
      and coalesce(plan->'when'->>'endDate', plan->'when'->>'date') >= ${start}`,
  );
}

/**
 * The dated pages that end on `since` or later, for the desktop app. With `late`, open tasks past
 * their day come with `late: true`, so the app shows them on today as the web does.
 */
export async function allNotesTasks(
  db: DbOrTx,
  userId: string,
  since: DayKey,
  late: { today: DayKey; timeZone: string } | null,
) {
  const [tasks, overdue] = await Promise.all([
    notesTasks(db, userId, since, "9999-12-31"),
    late ? overdueNotesTasks(db, userId, late.today, late.timeZone) : [],
  ]);
  const lateIds = new Set(overdue.map((task) => task.pageId));
  return [
    ...tasks.filter((task) => !lateIds.has(task.pageId)),
    ...overdue.map((task) => ({ ...task, late: true })),
  ];
}

/**
 * Open tasks whose last day is before `today`. A task stays until it is ticked off, so Calendar
 * shows these on today. Tasks that Notes put in the backlog stay off: no edit and no due date for
 * the person's backlog days (the same rule as `inBacklog` in Notes).
 */
export function overdueNotesTasks(
  db: DbOrTx,
  userId: string,
  today: DayKey,
  timeZone: string,
): Promise<NotesTask[]> {
  return datedPages(
    db,
    userId,
    sql`plan->>'done' = 'false'
      and coalesce(plan->'when'->>'endDate', plan->'when'->>'date') < ${today}
      and ${outOfBacklog(userId, today, timeZone)}`,
  );
}

/**
 * Open tasks without a date. Calendar shows them on today, like late tasks. Tasks in the
 * backlog stay off.
 */
export async function undatedNotesTasks(
  db: DbOrTx,
  userId: string,
  today: DayKey,
  timeZone: string,
): Promise<{ pageId: string; title: string }[]> {
  try {
    const result = await db.execute<{ id: string; title: Stored<string> }>(sql`
      select id, title
      from notes.page
      where workspace_id in ${memberOf(userId)}
        and plan->>'done' = 'false'
        and plan->'when'->>'date' is null
        and ${outOfBacklog(userId, today, timeZone)}
      order by updated_at desc`);
    return result.rows.map((row) => ({
      pageId: row.id,
      title: openTaskTitle(row),
    }));
  } catch (error) {
    return noPagesWhenNotReady(error);
  }
}

// The same rule as `inBacklog` in Notes: no edit and no due date for the person's backlog days.
function outOfBacklog(userId: string, today: DayKey, timeZone: string) {
  const backlogDays = sql`coalesce(
    (select backlog_days from notes.task_setting where user_id = ${userId}),
    ${DEFAULT_BACKLOG_DAYS})`;
  return sql`(${backlogDays} = 0 or greatest(
    (updated_at at time zone ${timeZone})::date,
    coalesce(plan->'when'->>'endDate', plan->'when'->>'date')::date
  ) > ${today}::date - ${backlogDays})`;
}

function noPagesWhenNotReady(error: unknown): [] {
  const code = (error as { code?: string }).code;
  if (code && NOT_READY.has(code)) return [];
  // Without the grant the calendar still works, only without Notes tasks.
  if (code === "42501") {
    console.warn("Calendar cannot read notes.page. Deploy Notes again.");
    return [];
  }
  throw error;
}

async function datedPages(
  db: DbOrTx,
  userId: string,
  filter: SQL,
): Promise<NotesTask[]> {
  try {
    const result = await db.execute<Row>(sql`
      select id, title, plan->'when' as "when", (plan->>'done')::boolean as done
      from notes.page
      where workspace_id in ${memberOf(userId)}
        and plan->'when'->>'date' is not null
        and ${filter}`);
    const tasks = result.rows.map((row) => ({
      pageId: row.id,
      title: openTaskTitle(row),
      when: {
        date: row.when.date,
        time: row.when.time ?? null,
        endDate: row.when.endDate ?? null,
        endTime: row.when.endTime ?? null,
        remind: row.when.remind ?? null,
      },
      done: row.done,
    }));
    // The database cannot sort encrypted titles.
    return tasks.sort(
      (a, b) =>
        a.when.date.localeCompare(b.when.date) ||
        (a.when.time ?? "").localeCompare(b.when.time ?? "") ||
        a.title.localeCompare(b.title),
    );
  } catch (error) {
    return noPagesWhenNotReady(error);
  }
}

/**
 * The person's own workspace: the oldest one they own, else the oldest one they joined. Calendar
 * ignores workspaces, so every task it adds goes here.
 */
export async function personalWorkspace(db: DbOrTx, actor: Actor) {
  const result = await db.execute<{ workspace_id: string }>(
    sql`select workspace_id from auth.members where user_id = ${actor.userId}
      order by role = 'owner' desc, created_at limit 1`,
  );
  const first = result.rows[0];
  if (!first) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Workspace not found." });
  }
  return first.workspace_id;
}

/**
 * Changes the date and task state of a Notes page, by the same rules as Notes. The reminder of the
 * desktop app stays, because Calendar does not show it. With `today`, a task ticked off moves to today.
 */
export async function setNotesPlan(
  db: DbOrTx,
  actor: Actor,
  pageId: string,
  change: {
    when: Omit<NotesWhen, "remind"> | null;
    done: boolean | null;
    today?: DayKey;
  },
) {
  try {
    const result = await db.execute<{ plan: NotesPlan | null }>(sql`
      select plan from notes.page
      where id = ${pageId} and workspace_id in ${memberOf(actor.userId)}`);
    const current = result.rows[0];
    if (!current) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Page not found." });
    }
    const remind = current.plan?.when?.remind ?? null;
    const when = change.when ? { ...change.when, remind } : null;
    const ticked =
      change.today && change.done === true && current.plan?.done !== true;
    const plan = tidyPlan({
      when: ticked ? tickedWhen(when, change.today!) : when,
      done: change.done,
    });
    await db.execute(sql`
      update notes.page
      set plan = ${plan ? JSON.stringify(plan) : null}::jsonb,
        updated_at = now(),
        updated_by = ${actor.userId}
      where id = ${pageId} and workspace_id in ${memberOf(actor.userId)}`);
    return { plan };
  } catch (error) {
    if ((error as { code?: string }).code === "42501") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Calendar may not change Notes pages yet. Deploy Notes again.",
      });
    }
    throw error;
  }
}

/**
 * Makes an open task in Soroi Notes: an empty page with a due date, in one workspace of the person.
 * Notes' release grants the insert on these columns only.
 */
export async function createNotesTask(
  db: DbOrTx,
  actor: Actor,
  input: {
    workspaceId: string;
    title: string;
    when: Omit<NotesWhen, "remind">;
    text?: string;
  },
) {
  const plan = tidyPlan({ when: { ...input.when, remind: null }, done: false });
  const id = randomUUID();
  const title = sealText(keys, "notes.page.title", id, input.title);
  const doc = sealJson(keys, "notes.page.doc", id, docOfText(input.text ?? ""));
  try {
    const result = await db.execute<{ id: string }>(sql`
      insert into notes.page (id, workspace_id, title, doc, plan, created_by, updated_by)
      select ${id}, ${input.workspaceId}, ${title}, ${JSON.stringify(doc)}::jsonb,
        ${JSON.stringify(plan)}::jsonb, ${actor.userId}, ${actor.userId}
      where ${input.workspaceId}::uuid in ${memberOf(actor.userId)}
      returning id`);
    const created = result.rows[0];
    if (!created) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Workspace not found.",
      });
    }
    return { pageId: created.id };
  } catch (error) {
    if ((error as { code?: string }).code === "42501") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Calendar may not add Notes tasks yet. Deploy Notes again.",
      });
    }
    throw error;
  }
}
