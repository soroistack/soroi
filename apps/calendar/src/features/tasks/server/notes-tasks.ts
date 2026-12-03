import type { NotesPlan } from "@soroi/suite/notes-plan";
import type { Actor } from "~/features/calendars/server/service";
import type { NotesTask, NotesWhen } from "~/features/tasks/plan";
import type { DayKey } from "~/features/views/days";
import type { DbOrTx } from "~/platform/db";
import { tidyPlan } from "@soroi/suite/notes-plan";
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";

type Row = {
  id: string;
  title: string;
  when: NotesWhen;
  done: boolean | null;
};

// Postgres codes for a missing table or column: Notes is not migrated yet in this database.
const NOT_READY = new Set(["42P01", "42703", "3F000"]);

/**
 * The dated pages of Soroi Notes that touch [start, end). Notes owns the table. Calendar reads it and
 * changes only the plan, with the grants in ops/launch/roles.sql. Every member sees and edits every page.
 */
export async function notesTasks(
  db: DbOrTx,
  workspaceId: string,
  start: DayKey,
  end: DayKey,
): Promise<NotesTask[]> {
  try {
    const result = await db.execute<Row>(sql`
      select id, title, plan->'when' as "when", (plan->>'done')::boolean as done
      from notes.page
      where workspace_id = ${workspaceId}
        and plan->'when'->>'date' < ${end}
        and coalesce(plan->'when'->>'endDate', plan->'when'->>'date') >= ${start}
      order by plan->'when'->>'date', plan->'when'->>'time' nulls first, title`);
    return result.rows.map((row) => ({
      pageId: row.id,
      title: row.title.trim() || "Untitled",
      when: {
        date: row.when.date,
        time: row.when.time ?? null,
        endDate: row.when.endDate ?? null,
        endTime: row.when.endTime ?? null,
        remind: row.when.remind ?? null,
      },
      done: row.done,
    }));
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code && NOT_READY.has(code)) return [];
    // Without the grant the calendar still works, only without Notes tasks.
    if (code === "42501") {
      console.warn(
        "Calendar cannot read notes.page. Run ops/launch/roles.sql.",
      );
      return [];
    }
    throw error;
  }
}

/**
 * Changes the date and task state of a Notes page, by the same rules as Notes. The reminder of the
 * desktop app stays, because Calendar does not show it.
 */
export async function setNotesPlan(
  db: DbOrTx,
  actor: Actor,
  pageId: string,
  change: { when: Omit<NotesWhen, "remind"> | null; done: boolean | null },
) {
  try {
    const result = await db.execute<{ plan: NotesPlan | null }>(sql`
      select plan from notes.page
      where id = ${pageId} and workspace_id = ${actor.workspaceId}`);
    const current = result.rows[0];
    if (!current) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Page not found." });
    }
    const remind = current.plan?.when?.remind ?? null;
    const plan = tidyPlan({
      when: change.when ? { ...change.when, remind } : null,
      done: change.done,
    });
    await db.execute(sql`
      update notes.page
      set plan = ${plan ? JSON.stringify(plan) : null}::jsonb,
        updated_at = now(),
        updated_by = ${actor.userId}
      where id = ${pageId} and workspace_id = ${actor.workspaceId}`);
    return { plan };
  } catch (error) {
    if ((error as { code?: string }).code === "42501") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message:
          "Calendar may not change Notes pages yet. Run ops/launch/roles.sql.",
      });
    }
    throw error;
  }
}
