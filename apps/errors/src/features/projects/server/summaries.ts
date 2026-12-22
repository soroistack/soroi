import type { Db } from "~/platform/db";
import { and, eq, gt, sql } from "drizzle-orm";
import { issueCounts } from "~/features/issues/server/queries";
import { event, project } from "~/platform/schema";

const HOUR = 3_600_000;

export function projectSummaries(db: Db, workspaceId: string, now: Date) {
  const projects = db
    .select()
    .from(project)
    .where(eq(project.workspaceId, workspaceId))
    .orderBy(project.name)
    .all();
  const currentHour = Math.floor(now.getTime() / HOUR);
  const summaries = projects.map((item) => {
    const rows = db
      .select({
        hour: sql<number>`cast(${event.timestamp} / ${HOUR} as integer)`.as(
          "hour",
        ),
        count: sql<number>`count(*)`,
      })
      .from(event)
      .where(
        and(
          eq(event.projectId, item.id),
          gt(event.timestamp, new Date((currentHour - 23) * HOUR)),
        ),
      )
      .groupBy(sql`hour`)
      .all();
    const hourly = Array.from({ length: 24 }, () => 0);
    for (const row of rows) {
      const index = 23 - (currentHour - Math.floor(row.hour));
      if (index >= 0 && index < 24) hourly[index] = row.count;
    }
    return {
      id: item.id,
      name: item.name,
      platform: item.platform,
      counts: issueCounts(db, { projectId: item.id }),
      events24h: hourly.reduce((sum, count) => sum + count, 0),
      hourly,
    };
  });
  const open = (counts: { new: number; regressed: number }) =>
    counts.new + counts.regressed;
  return summaries.sort(
    (a, b) => b.events24h - a.events24h || open(b.counts) - open(a.counts),
  );
}
