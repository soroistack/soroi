import { index, pgTable, primaryKey } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import { HetznerProject } from "~/features/project-pool/server/schema";
import {
  WORKSPACE_ROLES,
  WORKSPACE_STATUSES,
} from "~/features/workspaces/workspaces";

// The tenant. Every resource, plan, invoice and audit event belongs to one workspace.
export const Workspace = pgTable(
  "workspace",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    name: t.text().notNull(),
    // Null until the first resource needs a Hetzner project.
    hetznerProjectId: t
      .uuid()
      .references(() => HetznerProject.id, { onDelete: "restrict" }),
    status: t.text({ enum: WORKSPACE_STATUSES }).notNull().default("active"),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [
    index("workspace_hetzner_project_idx").on(table.hetznerProjectId),
  ],
);

export const WorkspaceMember = pgTable(
  "workspace_member",
  (t) => ({
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    userId: t
      .text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: t.text({ enum: WORKSPACE_ROLES }).notNull().default("owner"),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    index("workspace_member_user_idx").on(table.userId),
  ],
);
