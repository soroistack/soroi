import { index, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { newslettersSchema } from "~/platform/newsletters-schema";

export const contact = newslettersSchema.table(
  "contact",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    address: text().notNull(),
    name: text().notNull().default(""),
    tags: text().array().notNull().default([]),
    consentAt: timestamp({ withTimezone: true }),
    consentSource: text().notNull().default(""),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.workspaceId, table.address),
    index().on(table.workspaceId, table.createdAt),
  ],
);

export type ContactRow = typeof contact.$inferSelect;
