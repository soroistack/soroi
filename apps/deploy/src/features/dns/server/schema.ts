import type { DnsRecordSet } from "~/providers/hetzner/resources/zones";
import { pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { CloudResource } from "~/features/cloud-resources/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";

// One row per zone Dokkr hosts. The unique name keeps a domain in one workspace only.
// recordSets mirrors the zone's record sets. Dokkr rewrites it after every change.
export const DnsZone = pgTable(
  "dns_zone",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    resourceId: t
      .uuid()
      .notNull()
      .unique()
      .references(() => CloudResource.id, { onDelete: "cascade" }),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    recordSets: t.jsonb().$type<DnsRecordSet[]>().notNull().default([]),
    recordsSyncedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [uniqueIndex("dns_zone_name_idx").on(table.name)],
);
