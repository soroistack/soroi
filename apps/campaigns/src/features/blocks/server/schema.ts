import { text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { BLOCK_REASONS } from "~/features/blocks/block-reason";
import { campaignsSchema } from "~/platform/campaigns-schema";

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
