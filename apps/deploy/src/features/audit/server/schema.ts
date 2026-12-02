import type { AuditChanges, AuditDetails } from "~/features/audit/audit";
import { index, pgTable } from "drizzle-orm/pg-core";
import {
  AUDIT_ACTOR_TYPES,
  AUDIT_EVENT_TYPES,
  AUDIT_SUBJECT_TYPES,
} from "~/features/audit/audit";
import { Workspace } from "~/features/workspaces/server/schema";

// Append-only log of who did what. Platform events (project pool) have no workspace.
export const AuditEvent = pgTable(
  "audit_event",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    actorType: t.text({ enum: AUDIT_ACTOR_TYPES }).notNull(),
    // A user ID for user, mcp and the old assistant actors. Null for system.
    actorId: t.text(),
    actorLabel: t.text(),
    type: t.text({ enum: AUDIT_EVENT_TYPES }).notNull(),
    subjectType: t.text({ enum: AUDIT_SUBJECT_TYPES }).notNull(),
    // Text, because Hetzner IDs are numbers and Dokkr IDs are UUIDs. Null when the subject does not exist yet.
    subjectId: t.text(),
    subjectLabel: t.text().notNull(),
    changes: t.jsonb().$type<AuditChanges>(),
    details: t.jsonb().$type<AuditDetails>(),
    ip: t.text(),
    userAgent: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    index("audit_event_workspace_created_idx").on(
      table.workspaceId,
      table.createdAt.desc(),
      table.id.desc(),
    ),
    // The superadmin's platform-wide log, newest first, and its actor filter.
    index("audit_event_created_idx").on(
      table.createdAt.desc(),
      table.id.desc(),
    ),
    index("audit_event_actor_created_idx").on(
      table.actorType,
      table.createdAt.desc(),
    ),
    index("audit_event_subject_idx").on(
      table.workspaceId,
      table.subjectType,
      table.subjectId,
    ),
  ],
);
