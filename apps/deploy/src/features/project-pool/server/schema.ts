import { pgTable } from "drizzle-orm/pg-core";
import { PROJECT_ROW_PURPOSES } from "~/features/project-pool/project-pool";

// A Hetzner project that Dokkr owns. Workspaces are placed in "workspaces" projects. The token is encrypted.
export const HetznerProject = pgTable("hetzner_project", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  name: t.text().notNull().unique(),
  purpose: t
    .text({ enum: PROJECT_ROW_PURPOSES })
    .notNull()
    .default("workspaces"),
  encryptedToken: t.text().notNull(),
  maxWorkspaces: t.integer().notNull().default(50),
  acceptsWorkspaces: t.boolean().notNull().default(true),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}));
