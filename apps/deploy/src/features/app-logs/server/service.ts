import type { LogFilters } from "~/features/app-logs/app-logs";
import type { DbOrTx } from "~/platform/db";
import type { Clock } from "~/providers/hetzner/clock";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  lt,
  lte,
  sql,
} from "drizzle-orm";
import {
  LOGS_PAGE_SIZE,
  MAX_BYTES_PER_APP,
  MAX_EXPORT_LINES,
  MAX_LINES_PER_APP,
  RETENTION_DAYS,
} from "~/features/app-logs/app-logs";
import { levelsFor } from "~/features/app-logs/log-level";
import { AppLogBatch, AppLogLine } from "~/features/app-logs/server/schema";
import { deploymentsByIds, getOwnedApp } from "~/features/apps/server/service";
import { recordEvent } from "~/features/audit/server/service";
import { systemClock } from "~/providers/hetzner/clock";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_EXPORT_BYTES = 5 * 1024 * 1024;
const PRUNE_CHUNK = 10_000;

const LINE_COLUMNS = {
  id: AppLogLine.id,
  deploymentId: AppLogLine.deploymentId,
  at: AppLogLine.at,
  stream: AppLogLine.stream,
  level: AppLogLine.level,
  text: AppLogLine.text,
};

// LIKE treats % and _ as wildcards. A search for "50%" means the text "50%".
function likePattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

function filterWhere(appId: string, filters: LogFilters) {
  const levels = levelsFor(filters.level ?? "all");
  return and(
    eq(AppLogLine.appId, appId),
    filters.q ? ilike(AppLogLine.text, likePattern(filters.q)) : undefined,
    levels ? inArray(AppLogLine.level, levels) : undefined,
    filters.stream ? eq(AppLogLine.stream, filters.stream) : undefined,
  );
}

async function versionsOf(
  db: DbOrTx,
  appId: string,
  lines: { deploymentId: string | null }[],
) {
  const ids = [...new Set(lines.flatMap((line) => line.deploymentId ?? []))];
  const rows = await deploymentsByIds(db, ids);
  return rows
    .filter((row) => row.appId === appId)
    .map((row) => ({
      id: row.id,
      commitSha: row.commitSha,
      createdAt: row.createdAt.toISOString(),
    }));
}

function toLine(row: {
  id: number;
  deploymentId: string | null;
  at: Date;
  stream: "stdout" | "stderr" | "dokkr";
  level: "error" | "warn" | "info" | "debug" | null;
  text: string;
}) {
  return { ...row, at: row.at.toISOString() };
}
export type AppLogLineView = ReturnType<typeof toLine>;

// Newest first. nextCursor pages back in time. headId is the newest line of the app, filters
// or not, so the live tail starts right after what existed when the page loaded.
export async function listAppLogs(
  db: DbOrTx,
  workspaceId: string,
  input: LogFilters & {
    appId: string;
    cursor?: number | null;
    limit?: number;
  },
) {
  const app = await getOwnedApp(db, workspaceId, input.appId);
  const limit = input.limit ?? LOGS_PAGE_SIZE;
  const rows = await db
    .select(LINE_COLUMNS)
    .from(AppLogLine)
    .where(
      and(
        filterWhere(app.id, input),
        input.cursor ? lt(AppLogLine.id, input.cursor) : undefined,
      ),
    )
    .orderBy(desc(AppLogLine.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const [head] = input.cursor
    ? [null]
    : await db
        .select({ id: AppLogLine.id })
        .from(AppLogLine)
        .where(eq(AppLogLine.appId, app.id))
        .orderBy(desc(AppLogLine.id))
        .limit(1);
  return {
    lines: page.map(toLine),
    versions: await versionsOf(db, app.id, page),
    nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
    headId: head?.id ?? 0,
  };
}

// New lines after `after`, oldest first, until the person leaves or an hour passes.
export async function* watchAppLogs(
  db: DbOrTx,
  args: LogFilters & {
    workspaceId: string;
    appId: string;
    after: number;
    signal?: AbortSignal;
    clock?: Clock;
    pollMs?: number;
    maxWatchMs?: number;
  },
) {
  const clock = args.clock ?? systemClock;
  const app = await getOwnedApp(db, args.workspaceId, args.appId);
  const deadline = clock.now() + (args.maxWatchMs ?? 60 * 60 * 1000);
  let after = args.after;
  while (!args.signal?.aborted) {
    const rows = await db
      .select(LINE_COLUMNS)
      .from(AppLogLine)
      .where(and(filterWhere(app.id, args), gt(AppLogLine.id, after)))
      .orderBy(asc(AppLogLine.id))
      .limit(500);
    const last = rows.at(-1);
    if (last) {
      after = last.id;
      yield {
        lines: rows.map(toLine),
        versions: await versionsOf(db, app.id, rows),
      };
    }
    if (rows.length === 500) continue;
    if (clock.now() >= deadline) return;
    try {
      await clock.sleep(args.pollMs ?? 1000, args.signal);
    } catch {
      return;
    }
  }
}

// Plain text, oldest first: the newest matching lines up to 20,000 lines or 5 MB.
export async function exportAppLogs(
  db: DbOrTx,
  workspaceId: string,
  input: LogFilters & { appId: string },
) {
  const app = await getOwnedApp(db, workspaceId, input.appId);
  const rows = await db
    .select(LINE_COLUMNS)
    .from(AppLogLine)
    .where(filterWhere(app.id, input))
    .orderBy(desc(AppLogLine.id))
    .limit(MAX_EXPORT_LINES);
  const out: string[] = [];
  let bytes = 0;
  for (const row of rows) {
    const line = `${row.at.toISOString()} ${row.stream} ${row.level ?? "-"} ${row.text}`;
    bytes += Buffer.byteLength(line, "utf8") + 1;
    if (bytes > MAX_EXPORT_BYTES) break;
    out.push(line);
  }
  return {
    fileName: `${app.slug}-logs.txt`,
    text: `${out.reverse().join("\n")}\n`,
    lines: out.length,
    cut: out.length < rows.length || rows.length === MAX_EXPORT_LINES,
  };
}

export async function countAppLogs(db: DbOrTx, appId: string) {
  const [row] = await db
    .select({ lines: count() })
    .from(AppLogLine)
    .where(eq(AppLogLine.appId, appId));
  return row?.lines ?? 0;
}

export async function clearAppLogs(
  db: DbOrTx,
  input: {
    workspaceId: string;
    appId: string;
    actor: { type: "user"; id: string; label: string | null };
  },
) {
  const app = await getOwnedApp(db, input.workspaceId, input.appId);
  const deleted = await db
    .delete(AppLogLine)
    .where(eq(AppLogLine.appId, app.id))
    .returning({ id: AppLogLine.id });
  await db.delete(AppLogBatch).where(eq(AppLogBatch.appId, app.id));
  await recordEvent(db, {
    workspaceId: input.workspaceId,
    actor: input.actor,
    type: "app.logs_cleared",
    subject: { type: "app", id: app.id, label: app.name },
    details: { lines: deleted.length },
  });
  return { deleted: deleted.length };
}

// Deletes in chunks, so the job never holds one long lock on a big table.
async function deleteInChunks(
  db: DbOrTx,
  where: ReturnType<typeof and>,
): Promise<number> {
  let total = 0;
  for (;;) {
    const ids = db
      .select({ id: AppLogLine.id })
      .from(AppLogLine)
      .where(where)
      .limit(PRUNE_CHUNK);
    const deleted = await db
      .delete(AppLogLine)
      .where(inArray(AppLogLine.id, ids))
      .returning({ id: AppLogLine.id });
    total += deleted.length;
    if (deleted.length < PRUNE_CHUNK) return total;
  }
}

// Hourly: lines older than the retention, then the oldest lines of apps above their line or byte cap.
export async function pruneAppLogs(
  db: DbOrTx,
  now: Date,
  limits = {
    days: RETENTION_DAYS,
    linesPerApp: MAX_LINES_PER_APP,
    bytesPerApp: MAX_BYTES_PER_APP,
  },
) {
  const cutoff = new Date(now.getTime() - limits.days * DAY_MS);
  let deleted = await deleteInChunks(db, lt(AppLogLine.at, cutoff));
  await db
    .delete(AppLogBatch)
    .where(lt(AppLogBatch.receivedAt, new Date(cutoff.getTime() - DAY_MS)));
  const deleteUpTo = (appId: string, edgeId: number) =>
    deleteInChunks(
      db,
      and(eq(AppLogLine.appId, appId), lte(AppLogLine.id, edgeId)),
    );

  const overLines = await db
    .select({ appId: AppLogLine.appId })
    .from(AppLogLine)
    .groupBy(AppLogLine.appId)
    .having(sql`count(*) > ${limits.linesPerApp}`);
  for (const { appId } of overLines) {
    const [edge] = await db
      .select({ id: AppLogLine.id })
      .from(AppLogLine)
      .where(eq(AppLogLine.appId, appId))
      .orderBy(desc(AppLogLine.id))
      .offset(limits.linesPerApp)
      .limit(1);
    if (edge) deleted += await deleteUpTo(appId, edge.id);
  }

  const lineBytes = sql`octet_length(${AppLogLine.text})`;
  const overBytes = await db
    .select({ appId: AppLogLine.appId })
    .from(AppLogLine)
    .groupBy(AppLogLine.appId)
    .having(sql`sum(${lineBytes}) > ${limits.bytesPerApp}`);
  for (const { appId } of overBytes) {
    const newestFirst = db
      .select({
        id: AppLogLine.id,
        total:
          sql<number>`sum(${lineBytes}) over (order by ${AppLogLine.id} desc)`.as(
            "total",
          ),
      })
      .from(AppLogLine)
      .where(eq(AppLogLine.appId, appId))
      .as("newest_first");
    const [edge] = await db
      .select({ id: newestFirst.id })
      .from(newestFirst)
      .where(sql`${newestFirst.total} > ${limits.bytesPerApp}`)
      .orderBy(desc(newestFirst.id))
      .limit(1);
    if (edge) deleted += await deleteUpTo(appId, edge.id);
  }
  return { deleted };
}
