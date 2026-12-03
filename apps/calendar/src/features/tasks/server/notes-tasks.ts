import type { NotesTask, NotesWhen } from "~/features/tasks/plan";
import type { DayKey } from "~/features/views/days";
import type { DbOrTx } from "~/platform/db";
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
 * The dated pages of Soroi Notes that touch [start, end). Notes owns the table; Calendar only reads
 * it, with the grant in ops/launch/roles.sql. Every member of a workspace sees all its pages.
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
