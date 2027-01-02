import {
  index,
  integer,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import {
  NEWSLETTER_STATUSES,
  RECIPIENT_STATUSES,
} from "~/features/newsletters/newsletter-status";
import { newslettersSchema } from "~/platform/newsletters-schema";

export const newsletter = newslettersSchema.table(
  "newsletter",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    subject: text().notNull().default(""),
    previewText: text().notNull().default(""),
    html: text().notNull(),
    revision: integer().notNull().default(1),
    tags: text().array().notNull().default([]),
    status: text({ enum: NEWSLETTER_STATUSES }).notNull().default("draft"),
    scheduledAt: timestamp({ withTimezone: true }),
    startedAt: timestamp({ withTimezone: true }),
    finishedAt: timestamp({ withTimezone: true }),
    holdUntil: timestamp({ withTimezone: true }),
    note: text().notNull().default(""),
    createdBy: uuid().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.workspaceId, table.updatedAt),
    index().on(table.status),
  ],
);

export const recipient = newslettersSchema.table(
  "recipient",
  {
    id: uuid().primaryKey().defaultRandom(),
    newsletterId: uuid()
      .notNull()
      .references(() => newsletter.id, { onDelete: "cascade" }),
    workspaceId: uuid().notNull(),
    address: text().notNull(),
    status: text({ enum: RECIPIENT_STATUSES }).notNull().default("waiting"),
    reason: text().notNull().default(""),
    tries: integer().notNull().default(0),
    postedAt: timestamp({ withTimezone: true }),
    leaseUntil: timestamp({ withTimezone: true }),
    unsubscribedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    unique().on(table.newsletterId, table.address),
    index().on(table.status, table.leaseUntil),
    index().on(table.workspaceId, table.address),
  ],
);

export type NewsletterRow = typeof newsletter.$inferSelect;
export type RecipientRow = typeof recipient.$inferSelect;
