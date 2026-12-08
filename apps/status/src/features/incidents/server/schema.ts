import { index, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { monitor } from "~/features/monitors/server/schema";
import { statusSchema } from "~/platform/status-schema";

export const incident = statusSchema.table(
  "incident",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    // "incident" or "maintenance".
    kind: text().notNull(),
    title: text().notNull(),
    // Incidents: "degraded" or "down". Maintenance: "maintenance".
    impact: text().notNull(),
    // The status of the last update. See features/incidents/statuses.ts.
    status: text().notNull(),
    // Incidents: when it began. Maintenance: the planned window.
    startsAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp({ withTimezone: true }),
    resolvedAt: timestamp({ withTimezone: true }),
    // Markdown.
    postmortem: text(),
    postmortemAt: timestamp({ withTimezone: true }),
    createdBy: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId, table.startsAt)],
);

// An incident without monitors shows on every page of its workspace.
export const incidentMonitor = statusSchema.table(
  "incident_monitor",
  {
    incidentId: uuid()
      .notNull()
      .references(() => incident.id, { onDelete: "cascade" }),
    monitorId: uuid()
      .notNull()
      .references(() => monitor.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.incidentId, table.monitorId] }),
    index().on(table.monitorId),
  ],
);

export const incidentUpdate = statusSchema.table(
  "incident_update",
  {
    id: uuid().primaryKey().defaultRandom(),
    incidentId: uuid()
      .notNull()
      .references(() => incident.id, { onDelete: "cascade" }),
    status: text().notNull(),
    body: text().notNull(),
    createdBy: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.incidentId, table.createdAt)],
);
