import { index, pgTable } from "drizzle-orm/pg-core";
import { site } from "~/features/sites/server/schema";

// One row per pageview or custom event. No cookies, IP addresses or user agents are stored.
export const event = pgTable(
  "event",
  (t) => ({
    id: t.bigserial({ mode: "number" }).primaryKey(),
    siteId: t
      .uuid()
      .notNull()
      .references(() => site.id, { onDelete: "cascade" }),
    at: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
    name: t.text().notNull(),
    path: t.text().notNull(),
    entry: t.boolean().notNull().default(false),
    referrerHost: t.text().notNull().default(""),
    utmSource: t.text().notNull().default(""),
    utmMedium: t.text().notNull().default(""),
    utmCampaign: t.text().notNull().default(""),
    country: t.text().notNull().default(""),
    device: t.text().notNull().default(""),
    browser: t.text().notNull().default(""),
    visitorId: t.text().notNull(),
  }),
  (table) => [index().on(table.siteId, table.at)],
);

// The salt for visitor ids. A new one each UTC day; old ones are deleted, so ids cannot be linked across days.
export const dailySalt = pgTable("daily_salt", (t) => ({
  day: t.text().primaryKey(),
  salt: t.text().notNull(),
}));
