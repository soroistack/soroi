import type {
  Breadcrumb,
  EventLevel,
  EventUser,
  ExceptionInfo,
  RequestInfo,
} from "~/features/events/event-types";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const project = sqliteTable("project", {
  id: text().primaryKey(),
  name: text().notNull(),
  // A docs platform id, e.g. "laravel". The setup page opens its guide.
  platform: text().notNull(),
  // The Soroi workspace that owns the project. It lives in the identity database, so there is no foreign key.
  workspaceId: text().notNull().default(""),
  // The key in the DSN. It is public by design: browsers send it.
  publicKey: text().notNull().unique(),
  // The Soroi project key (keys.project_keys in the identity database) whose events land here
  // when the SDK names no project. The first event with a new key makes the project.
  soroiKeyId: text().unique(),
  emailAlerts: integer({ mode: "boolean" }).notNull().default(true),
  alertedAt: integer({ mode: "timestamp_ms" }),
  createdAt: integer({ mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type IssueStatus = "new" | "regressed" | "resolved" | "ignored";

export const issue = sqliteTable(
  "issue",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    projectId: text()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    fingerprint: text().notNull(),
    title: text().notNull(),
    subtitle: text().notNull(),
    culprit: text(),
    level: text().$type<EventLevel>().notNull(),
    status: text().$type<IssueStatus>().notNull().default("new"),
    eventCount: integer().notNull().default(0),
    firstSeen: integer({ mode: "timestamp_ms" }).notNull(),
    lastSeen: integer({ mode: "timestamp_ms" }).notNull(),
    firstRelease: text(),
    lastRelease: text(),
    regressedAt: integer({ mode: "timestamp_ms" }),
    resolvedAt: integer({ mode: "timestamp_ms" }),
    alertPending: integer({ mode: "boolean" }).notNull().default(false),
  },
  (table) => [
    uniqueIndex("issue_project_fingerprint").on(
      table.projectId,
      table.fingerprint,
    ),
    index("issue_project_last_seen").on(table.projectId, table.lastSeen),
  ],
);

export const event = sqliteTable(
  "event",
  {
    id: text().primaryKey(),
    issueId: integer()
      .notNull()
      .references(() => issue.id, { onDelete: "cascade" }),
    projectId: text()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    platform: text().notNull(),
    sdk: text(),
    level: text().$type<EventLevel>().notNull(),
    timestamp: integer({ mode: "timestamp_ms" }).notNull(),
    release: text(),
    environment: text(),
    message: text(),
    exception: text({ mode: "json" }).$type<ExceptionInfo | null>(),
    request: text({ mode: "json" }).$type<RequestInfo | null>(),
    user: text({ mode: "json" }).$type<EventUser | null>(),
    tags: text({ mode: "json" }).$type<Record<string, string>>().notNull(),
    breadcrumbs: text({ mode: "json" }).$type<Breadcrumb[]>().notNull(),
  },
  (table) => [
    index("event_issue_timestamp").on(table.issueId, table.timestamp),
    index("event_project_environment").on(
      table.projectId,
      table.environment,
      table.issueId,
    ),
  ],
);

// A bug report that a person wrote in the app. It is not grouped into issues.
export const report = sqliteTable(
  "report",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    projectId: text()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    message: text().notNull(),
    email: text(),
    release: text(),
    environment: text(),
    platform: text().notNull(),
    sdk: text(),
    tags: text({ mode: "json" }).$type<Record<string, string>>().notNull(),
    breadcrumbs: text({ mode: "json" }).$type<Breadcrumb[]>().notNull(),
    // The app's last error event before the report. It may not exist here, e.g. when it was rate limited.
    lastEventId: text(),
    createdAt: integer({ mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("report_project_created").on(table.projectId, table.createdAt),
  ],
);

export const schema = { project, issue, event, report };
