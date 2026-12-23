import { index, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { campaignsSchema } from "~/platform/campaigns-schema";

export const contact = campaignsSchema.table(
  "contact",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    // Lower case.
    address: text().notNull(),
    name: text().notNull().default(""),
    tags: text().array().notNull().default([]),
    // Without a date the person never agreed, and gets no mail.
    consentAt: timestamp({ withTimezone: true }),
    // Where they agreed, like "Sign-up form in the shop".
    consentSource: text().notNull().default(""),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.workspaceId, table.address),
    index().on(table.workspaceId, table.createdAt),
  ],
);

export type ContactRow = typeof contact.$inferSelect;
