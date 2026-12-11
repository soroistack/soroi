import type { NormalizedReport } from "~/features/events/protocol";
import type { Db } from "~/platform/db";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { event, issue, report } from "~/platform/schema";

export function saveReport(db: Db, projectId: string, input: NormalizedReport) {
  return db
    .insert(report)
    .values({ projectId, ...input })
    .returning({ id: report.id })
    .get().id;
}

// The issue of each last event id that this project stored.
function linkedEvents(db: Db, projectId: string, eventIds: string[]) {
  if (eventIds.length === 0)
    return new Map<string, { issueId: number; title: string }>();
  const rows = db
    .select({ id: event.id, issueId: event.issueId, title: issue.title })
    .from(event)
    .innerJoin(issue, eq(issue.id, event.issueId))
    .where(and(eq(event.projectId, projectId), inArray(event.id, eventIds)))
    .all();
  return new Map(
    rows.map((row) => [row.id, { issueId: row.issueId, title: row.title }]),
  );
}

export function listReports(db: Db, projectId: string, limit = 200) {
  const rows = db
    .select({
      id: report.id,
      message: report.message,
      email: report.email,
      release: report.release,
      platform: report.platform,
      tags: report.tags,
      lastEventId: report.lastEventId,
      createdAt: report.createdAt,
    })
    .from(report)
    .where(eq(report.projectId, projectId))
    .orderBy(desc(report.createdAt), desc(report.id))
    .limit(limit)
    .all();
  const links = linkedEvents(
    db,
    projectId,
    rows.flatMap((row) => (row.lastEventId ? [row.lastEventId] : [])),
  );
  return rows.map((row) => ({
    ...row,
    os: row.tags.os ?? null,
    linkedIssue: row.lastEventId ? (links.get(row.lastEventId) ?? null) : null,
  }));
}

export function getReport(db: Db, projectId: string, reportId: number) {
  const row = db
    .select()
    .from(report)
    .where(and(eq(report.id, reportId), eq(report.projectId, projectId)))
    .get();
  if (!row) return null;
  const links = linkedEvents(
    db,
    projectId,
    row.lastEventId ? [row.lastEventId] : [],
  );
  return {
    ...row,
    linkedIssue: row.lastEventId ? (links.get(row.lastEventId) ?? null) : null,
  };
}

export function reportCount(db: Db, projectId: string) {
  return (
    db
      .select({ count: count() })
      .from(report)
      .where(eq(report.projectId, projectId))
      .get()?.count ?? 0
  );
}
