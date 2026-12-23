import { text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { BLOCK_REASONS } from "~/features/blocks/block-reason";
import { campaignsSchema } from "~/platform/campaigns-schema";

// Addresses that never get marketing mail again. The list is apart from the contacts, so a deleted
// contact or a new import cannot bring anybody back.
export const block = campaignsSchema.table(
  "block",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    address: text().notNull(),
    reason: text({ enum: BLOCK_REASONS }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.workspaceId, table.address)],
);
