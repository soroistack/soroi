import type { NormalizedReport } from "~/features/events/protocol";
import type { IssueScope } from "~/features/issues/server/queries";
import type { Db } from "~/platform/db";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { event, issue, project, report } from "~/platform/schema";

export function saveReport(db: Db, projectId: string, input: NormalizedReport) {
  return db
    .insert(report)
    .values({ projectId, ...input })
    .returning({ id: report.id })
    .get().id;
}

// The issue of each last event id. The SDK sends the id, so it links only to an event of the report's own project.
function linkedEvents(
  db: Db,
  reports: { projectId: string; lastEventId: string | null }[],
) {
  const links = new Map<string, { issueId: number; title: string }>();
  const eventIds = reports.flatMap((row) =>
    row.lastEventId ? [row.lastEventId] : [],
  );
  if (eventIds.length === 0) return links;
  const rows = db
    .select({
      id: event.id,
      projectId: event.projectId,
      issueId: event.issueId,
      title: issue.title,
    })
    .from(event)
    .innerJoin(issue, eq(issue.id, event.issueId))
    .where(inArray(event.id, eventIds))
    .all();
  for (const row of rows) {
    links.set(`${row.projectId}:${row.id}`, {
      issueId: row.issueId,
      title: row.title,
    });
  }
  return links;
}

function linkedIssue(
  links: Map<string, { issueId: number; title: string }>,
  row: { projectId: string; lastEventId: string | null },
) {
  if (!row.lastEventId) return null;
  return links.get(`${row.projectId}:${row.lastEventId}`) ?? null;
}

function scopeCondition(db: Db, scope: IssueScope) {
  if ("projectId" in scope) return eq(report.projectId, scope.projectId);
  return inArray(
    report.projectId,
    db
      .select({ id: project.id })
      .from(project)
      .where(eq(project.workspaceId, scope.workspaceId)),
  );
}

export function listReports(db: Db, scope: IssueScope, limit = 200) {
  const rows = db
    .select({
      id: report.id,
      projectId: report.projectId,
      projectName: project.name,
      message: report.message,
      email: report.email,
      release: report.release,
      platform: report.platform,
      tags: report.tags,
      lastEventId: report.lastEventId,
      createdAt: report.createdAt,
    })
    .from(report)
    .innerJoin(project, eq(project.id, report.projectId))
    .where(scopeCondition(db, scope))
    .orderBy(desc(report.createdAt), desc(report.id))
    .limit(limit)
    .all();
  const links = linkedEvents(db, rows);
  return rows.map((row) => ({
    ...row,
    os: row.tags.os ?? null,
    linkedIssue: linkedIssue(links, row),
  }));
}

export function getReport(db: Db, projectId: string, reportId: number) {
  const row = db
    .select()
    .from(report)
    .where(and(eq(report.id, reportId), eq(report.projectId, projectId)))
    .get();
  if (!row) return null;
  return { ...row, linkedIssue: linkedIssue(linkedEvents(db, [row]), row) };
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
