import { index, pgTable } from "drizzle-orm/pg-core";
import { HetznerProject } from "~/features/project-pool/server/schema";
import {
  APPROVAL_LEVELS,
  DEFAULT_APPROVAL_LEVEL,
  WORKSPACE_STATUSES,
} from "~/features/workspaces/workspaces";

// Deploy's settings for one Soroi workspace (same id). Every resource, plan, invoice and audit
// event belongs to one. A row exists only once `pnpm workspace:enable` turned Deploy on for it.
// People and roles live in Soroi Account (auth.members).
export const Workspace = pgTable(
  "workspace",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    // A copy of the Soroi workspace name, refreshed on each visit. Account renames it.
    name: t.text().notNull(),
    // Null until the first resource needs a Hetzner project.
    hetznerProjectId: t
      .uuid()
      .references(() => HetznerProject.id, { onDelete: "restrict" }),
    status: t.text({ enum: WORKSPACE_STATUSES }).notNull().default("active"),
    approvalLevel: t
      .text({ enum: APPROVAL_LEVELS })
      .notNull()
      .default(DEFAULT_APPROVAL_LEVEL),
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
