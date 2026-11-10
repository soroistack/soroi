import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { CLOUD_RESOURCE_KINDS } from "~/features/cloud-resources/cloud-resources";
import { HetznerProject } from "~/features/project-pool/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";

// Local mirror of Hetzner resources and the source of truth for ownership.
// A null workspaceId marks an Dokkr system resource, such as the egress firewall.
export const CloudResource = pgTable(
  "cloud_resource",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .references(() => Workspace.id, { onDelete: "restrict" }),
    hetznerProjectId: t
      .uuid()
      .notNull()
      .references(() => HetznerProject.id, { onDelete: "restrict" }),
    kind: t.text({ enum: CLOUD_RESOURCE_KINDS }).notNull(),
    // Text, because zone and storage box IDs may not stay numeric.
    hetznerId: t.text().notNull(),
    // Display name without the workspace prefix.
    name: t.text().notNull(),
    hetznerName: t.text().notNull(),
    // The provider's domain object for this kind (CloudResourceDataByKind).
    data: t.jsonb().$type<unknown>().notNull(),
    status: t.text(),
    location: t.text(),
    // Set when an Dokkr feature runs the resource for the tenant, e.g. "database:<id>".
    // Tenant operations refuse such rows. Only the owning feature changes them.
    managedBy: t.text(),
    syncedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    goneAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("cloud_resource_hetzner_idx").on(
      table.hetznerProjectId,
      table.kind,
      table.hetznerId,
    ),
    index("cloud_resource_workspace_kind_idx").on(
      table.workspaceId,
      table.kind,
    ),
  ],
);
