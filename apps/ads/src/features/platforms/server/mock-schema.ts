import {
  date,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { adAccount } from "~/features/accounts/server/schema";
import { CAMPAIGN_STATUSES } from "~/features/platforms/platform";
import { adsSchema } from "~/platform/ads-schema";

// The mock platform: what Google and Meta would hold for a demo account.
// Ads reads and changes it only through mock-api.ts, like it would call the real APIs.
export const mockCampaign = adsSchema.table(
  "mock_campaign",
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => adAccount.id, { onDelete: "cascade" }),
    name: text().notNull(),
    // "Search", "Performance Max", "Sales", ...: the platform's own campaign type.
    kind: text().notNull(),
    status: text({ enum: CAMPAIGN_STATUSES }).notNull(),
    dailyBudget: integer().notNull(),
    // How the made-up traffic behaves: cost per click in cents, click and result rates in basis points.
    cpc: integer().notNull(),
    ctrBp: integer().notNull(),
    resultBp: integer().notNull(),
    startDay: date({ mode: "string" }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.accountId)],
);

export const mockAd = adsSchema.table(
  "mock_ad",
  {
    id: uuid().primaryKey().defaultRandom(),
    campaignId: uuid()
      .notNull()
      .references(() => mockCampaign.id, { onDelete: "cascade" }),
    headline: text().notNull(),
    body: text().notNull(),
    cta: text().notNull(),
    link: text().notNull(),
    postId: uuid(),
    postTitle: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.campaignId)],
);

// One row per campaign and day, filled in on read up to now (mock-api.ts).
export const mockDay = adsSchema.table(
  "mock_day",
  {
    campaignId: uuid()
      .notNull()
      .references(() => mockCampaign.id, { onDelete: "cascade" }),
    day: date({ mode: "string" }).notNull(),
    spend: integer().notNull(),
    impressions: integer().notNull(),
    clicks: integer().notNull(),
    results: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.campaignId, table.day] })],
);
