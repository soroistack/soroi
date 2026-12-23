import type { ContentPart } from "~/features/campaigns/content";
import {
  index,
  integer,
  jsonb,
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
    // The line that inboxes show after the subject.
    previewText: text().notNull().default(""),
    parts: jsonb().$type<ContentPart[]>().notNull(),
    // People with one of these tags. Empty: everybody.
    tags: text().array().notNull().default([]),
    status: text({ enum: CAMPAIGN_STATUSES }).notNull().default("draft"),
    scheduledAt: timestamp({ withTimezone: true }),
    startedAt: timestamp({ withTimezone: true }),
    finishedAt: timestamp({ withTimezone: true }),
    // Soroi Send asked to wait, or does not answer. The campaign goes on by itself.
    holdUntil: timestamp({ withTimezone: true }),
    // Why it waits or was paused. Empty when a person paused it.
    note: text().notNull().default(""),
    createdBy: uuid().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.workspaceId, table.updatedAt),
    index().on(table.status),
  ],
);

// Everybody a campaign goes to, written once when it starts. The id is the idempotency key at
// Soroi Send and the unsubscribe link, so it never changes.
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
    // Why it bounced, failed or was skipped.
    reason: text().notNull().default(""),
    // Calls to Send since the row last waited. Above 1 an earlier answer got lost.
    tries: integer().notNull().default(0),
    postedAt: timestamp({ withTimezone: true }),
    // Another worker may take the row after this moment.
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
