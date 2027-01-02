import {
  index,
  integer,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import {
  CAMPAIGN_STATUSES,
  RECIPIENT_STATUSES,
} from "~/features/campaigns/campaign-status";
import { campaignsSchema } from "~/platform/campaigns-schema";

export const campaign = campaignsSchema.table(
  "campaign",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    subject: text().notNull().default(""),
    previewText: text().notNull().default(""),
    html: text().notNull(),
    revision: integer().notNull().default(1),
    tags: text().array().notNull().default([]),
    status: text({ enum: CAMPAIGN_STATUSES }).notNull().default("draft"),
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

export const recipient = campaignsSchema.table(
  "recipient",
  {
    id: uuid().primaryKey().defaultRandom(),
    campaignId: uuid()
      .notNull()
      .references(() => campaign.id, { onDelete: "cascade" }),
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
    unique().on(table.campaignId, table.address),
    index().on(table.status, table.leaseUntil),
    index().on(table.workspaceId, table.address),
  ],
);

export type CampaignRow = typeof campaign.$inferSelect;
export type RecipientRow = typeof recipient.$inferSelect;
