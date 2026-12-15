import type { IssueTab } from "~/features/issues/issue-tabs";
import type { Db } from "~/platform/db";
import type { IssueStatus } from "~/platform/schema";
import { and, desc, eq, gt, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { event, issue, project } from "~/platform/schema";

const HOUR = 3_600_000;

const TAB_STATUSES: Record<IssueTab, IssueStatus[]> = {
  inbox: ["new", "regressed"],
  resolved: ["resolved"],
  ignored: ["ignored"],
};

export function hourlyCounts(
  db: Db,
  issueIds: number[],
  hours: number,
  now: Date,
) {
  const result = new Map<number, number[]>();
  if (issueIds.length === 0) return result;
  const currentHour = Math.floor(now.getTime() / HOUR);
  const rows = db
    .select({
      issueId: event.issueId,
      hour: sql<number>`cast(${event.timestamp} / ${HOUR} as integer)`.as(
        "hour",
      ),
      count: sql<number>`count(*)`,
    })
    .from(event)
    .where(
      and(
        inArray(event.issueId, issueIds),
        gt(event.timestamp, new Date((currentHour - hours + 1) * HOUR)),
      ),
    )
    .groupBy(event.issueId, sql`hour`)
    .all();
  for (const id of issueIds) {
    result.set(
      id,
      Array.from({ length: hours }, () => 0),
    );
  }
  for (const row of rows) {
    const buckets = result.get(row.issueId);
    const index = hours - 1 - (currentHour - Math.floor(row.hour));
    if (buckets && index >= 0 && index < hours) buckets[index] = row.count;
  }
  return result;
}

const TIMELINE_SIZES = [
  60_000,
  300_000,
  900_000,
  1_800_000,
  HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  24 * HOUR,
  7 * 24 * HOUR,
  30 * 24 * HOUR,
];

// Buckets end at `now` and cover the issue's whole life in at most 60 points.
export function issueTimeline(
  db: Db,
  issueId: number,
  firstSeen: Date,
  now: Date,
) {
  const span = Math.max(0, now.getTime() - firstSeen.getTime());
  const size =
    TIMELINE_SIZES.find((candidate) => span / candidate < 60) ?? 30 * 24 * HOUR;
  const length = Math.max(12, Math.floor(span / size) + 1);
  const rows = db
    .select({
      ago: sql<number>`cast((${now.getTime()} - ${event.timestamp}) / ${size} as integer)`.as(
        "ago",
      ),
      count: sql<number>`count(*)`,
    })
    .from(event)
    .where(eq(event.issueId, issueId))
    .groupBy(sql`ago`)
    .all();
  const values = Array.from({ length }, () => 0);
  for (const row of rows) {
    const index = length - 1 - Math.max(0, row.ago);
    if (index >= 0) values[index] = (values[index] ?? 0) + row.count;
  }
  return { size, values };
}

const userKey = sql`coalesce(json_extract(${event.user}, '$.id'), json_extract(${event.user}, '$.email'), json_extract(${event.user}, '$.ipAddress'))`;

export function userCounts(db: Db, issueIds: number[]) {
  if (issueIds.length === 0) return new Map<number, number>();
  const rows = db
    .select({
      issueId: event.issueId,
      users: sql<number>`count(distinct ${userKey})`,
    })
    .from(event)
    .where(inArray(event.issueId, issueIds))
    .groupBy(event.issueId)
    .all();
  return new Map(rows.map((row) => [row.issueId, row.users]));
}

function environments(db: Db, issueIds: number[]) {
  if (issueIds.length === 0) return new Map<number, string[]>();
  const rows = db
    .selectDistinct({ issueId: event.issueId, environment: event.environment })
    .from(event)
    .where(inArray(event.issueId, issueIds))
    .orderBy(event.environment)
    .all();
  const result = new Map<number, string[]>();
  for (const row of rows) {
    if (!row.environment) continue;
    result.set(row.issueId, [
      ...(result.get(row.issueId) ?? []),
      row.environment,
    ]);
  }
  return result;
}

function latestRequests(db: Db, issueIds: number[]) {
  if (issueIds.length === 0) return new Map<number, string>();
  const rows = db
    .select({
      issueId: event.issueId,
      method: sql<string | null>`json_extract(${event.request}, '$.method')`,
      url: sql<string | null>`json_extract(${event.request}, '$.url')`,
      timestamp: sql<number>`max(${event.timestamp})`,
    })
    .from(event)
    .where(
      and(inArray(event.issueId, issueIds), sql`${event.request} is not null`),
    )
    .groupBy(event.issueId)
    .all();
  const result = new Map<number, string>();
  for (const row of rows) {
    if (!row.url) continue;
    result.set(
      row.issueId,
      [row.method, URL.parse(row.url)?.pathname ?? row.url]
        .filter(Boolean)
        .join(" "),
    );
  }
  return result;
}

export type IssueScope = { projectId: string } | { workspaceId: string };

function scopeCondition(db: Db, scope: IssueScope) {
  if ("projectId" in scope) return eq(issue.projectId, scope.projectId);
  return inArray(
    issue.projectId,
    db
      .select({ id: project.id })
      .from(project)
      .where(eq(project.workspaceId, scope.workspaceId)),
  );
}

function eventScopeCondition(db: Db, scope: IssueScope) {
  if ("projectId" in scope) return eq(event.projectId, scope.projectId);
  return inArray(
    event.projectId,
    db
      .select({ id: project.id })
      .from(project)
      .where(eq(project.workspaceId, scope.workspaceId)),
  );
}

// An issue is in an environment when one of its events is.
function environmentCondition(db: Db, scope: IssueScope, environment: string) {
  return inArray(
    issue.id,
    db
      .selectDistinct({ id: event.issueId })
      .from(event)
      .where(
        and(eventScopeCondition(db, scope), eq(event.environment, environment)),
      ),
  );
}

export function listEnvironments(db: Db, scope: IssueScope) {
  return db
    .selectDistinct({ environment: event.environment })
    .from(event)
    .where(and(eventScopeCondition(db, scope), isNotNull(event.environment)))
    .orderBy(event.environment)
    .all()
    .map((row) => row.environment as string);
}

export function listIssues(
  db: Db,
  scope: IssueScope,
  filter: { tab: IssueTab; query?: string; environment?: string },
  now: Date,
) {
  const conditions = [
    scopeCondition(db, scope),
    inArray(issue.status, TAB_STATUSES[filter.tab]),
  ];
  if (filter.environment) {
    conditions.push(environmentCondition(db, scope, filter.environment));
  }
  if (filter.query) {
    const like = `%${filter.query.toLowerCase()}%`;
    conditions.push(
      sql`lower(${issue.title} || ' ' || ${issue.subtitle} || ' ' || coalesce(${issue.culprit}, '')) like ${like}`,
    );
  }
  const order =
    "projectId" in scope
      ? [
          // Regressions first: someone thought they were fixed.
          sql`case ${issue.status} when 'regressed' then 0 else 1 end`,
          desc(issue.lastSeen),
        ]
      : [desc(issue.lastSeen)];
  const rows = db
    .select({ issue, projectName: project.name })
    .from(issue)
    .innerJoin(project, eq(project.id, issue.projectId))
    .where(and(...conditions))
    .orderBy(...order)
    .limit(200)
    .all();
  const ids = rows.map((row) => row.issue.id);
  const counts = hourlyCounts(db, ids, 24, now);
  const users = userCounts(db, ids);
  const envs = environments(db, ids);
  const requests = latestRequests(db, ids);
  return rows.map(({ issue: row, projectName }) => ({
    id: row.id,
    projectId: row.projectId,
    projectName,
    title: row.title,
    subtitle: row.subtitle,
    culprit: row.culprit,
    environments: envs.get(row.id) ?? [],
    request: requests.get(row.id) ?? null,
    level: row.level,
    status: row.status,
    eventCount: row.eventCount,
    userCount: users.get(row.id) ?? 0,
    firstSeen: row.firstSeen,
    lastSeen: row.lastSeen,
    firstRelease: row.firstRelease,
    hourly: counts.get(row.id) ?? [],
  }));
}

export function issueCounts(db: Db, scope: IssueScope, environment?: string) {
  const rows = db
    .select({ status: issue.status, count: sql<number>`count(*)` })
    .from(issue)
    .where(
      and(
        scopeCondition(db, scope),
        environment ? environmentCondition(db, scope, environment) : undefined,
      ),
    )
    .groupBy(issue.status)
    .all();
  const byStatus = Object.fromEntries(
    rows.map((row) => [row.status, row.count]),
  );
  return {
    new: byStatus.new ?? 0,
    regressed: byStatus.regressed ?? 0,
    resolved: byStatus.resolved ?? 0,
    ignored: byStatus.ignored ?? 0,
  };
}

function tagSummary(db: Db, issueId: number) {
  const rows = db
    .select({
      tags: event.tags,
      release: event.release,
      environment: event.environment,
    })
    .from(event)
    .where(eq(event.issueId, issueId))
    .orderBy(desc(event.timestamp))
    .limit(500)
    .all();
  const counts = new Map<string, Map<string, number>>();
  function add(key: string, value: string | null | undefined) {
    if (!value) return;
    const values = counts.get(key) ?? new Map<string, number>();
    values.set(value, (values.get(value) ?? 0) + 1);
    counts.set(key, values);
  }
  for (const row of rows) {
    add("release", row.release);
    add("environment", row.environment);
    for (const [key, value] of Object.entries(row.tags)) add(key, value);
  }
  return [...counts.entries()].slice(0, 10).map(([key, values]) => ({
    key,
    total: [...values.values()].reduce((sum, value) => sum + value, 0),
    top: [...values.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([value, count]) => ({ value, count })),
  }));
}

export function getIssue(
  db: Db,
  projectId: string,
  issueId: number,
  eventId: string | undefined,
  now: Date,
) {
  const row = db
    .select()
    .from(issue)
    .where(and(eq(issue.projectId, projectId), eq(issue.id, issueId)))
    .get();
  if (!row) return null;

  const latest = db
    .select()
    .from(event)
    .where(eq(event.issueId, issueId))
    .orderBy(desc(event.timestamp))
    .limit(1)
    .get();
  const current =
    (eventId
      ? db
          .select()
          .from(event)
          .where(and(eq(event.issueId, issueId), eq(event.id, eventId)))
          .get()
      : undefined) ?? latest;
  if (!current) return null;

  const older = db
    .select({ id: event.id })
    .from(event)
    .where(
      and(eq(event.issueId, issueId), lt(event.timestamp, current.timestamp)),
    )
    .orderBy(desc(event.timestamp))
    .limit(1)
    .get();
  const newer = db
    .select({ id: event.id })
    .from(event)
    .where(
      and(eq(event.issueId, issueId), gt(event.timestamp, current.timestamp)),
    )
    .orderBy(event.timestamp)
    .limit(1)
    .get();
  const position = db
    .select({ count: sql<number>`count(*)` })
    .from(event)
    .where(
      and(eq(event.issueId, issueId), gt(event.timestamp, current.timestamp)),
    )
    .get();

  return {
    issue: {
      id: row.id,
      title: row.title,
      subtitle: row.subtitle,
      culprit: row.culprit,
      level: row.level,
      status: row.status,
      eventCount: row.eventCount,
      userCount: userCounts(db, [row.id]).get(row.id) ?? 0,
      firstSeen: row.firstSeen,
      lastSeen: row.lastSeen,
      firstRelease: row.firstRelease,
      lastRelease: row.lastRelease,
      regressedAt: row.regressedAt,
      resolvedAt: row.resolvedAt,
      timeline: issueTimeline(db, row.id, row.firstSeen, now),
      tags: tagSummary(db, row.id),
    },
    event: {
      ...current,
      position: (position?.count ?? 0) + 1,
      olderId: older?.id ?? null,
      newerId: newer?.id ?? null,
    },
  };
}

export type IssueDetail = NonNullable<ReturnType<typeof getIssue>>;
