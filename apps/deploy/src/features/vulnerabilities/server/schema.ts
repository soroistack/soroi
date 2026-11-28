import type { VulnerabilityAlert } from "~/features/vulnerabilities/vulnerabilities";
import { pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";

// Every feed item already read, per feed. A feed with no rows has not run yet: its first scan only records.
export const VulnerabilityFeedItem = pgTable(
  "vulnerability_feed_item",
  (t) => ({
    id: t.uuid().defaultRandom().primaryKey(),
    source: t.text().notNull(),
    itemId: t.text().notNull(),
    seenAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("vulnerability_feed_item_idx").on(table.source, table.itemId),
  ],
);

// Alerts for watched products, kept for the page's window (30 days). `key` is watch|kind|id.
export const VulnerabilityAlertRow = pgTable("vulnerability_alert", (t) => ({
  id: t.uuid().defaultRandom().primaryKey(),
  key: t.text().notNull().unique(),
  alert: t.jsonb().$type<VulnerabilityAlert>().notNull(),
  publishedAt: t.timestamp({ withTimezone: true }).notNull(),
  // When Dokkr first recorded it. A visitor sees it as new when this is after their previous visit.
  addedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
}));

// When a fixed version came out, from its release tag. releasedAt stays null while the tag does not exist.
export const VulnerabilityRelease = pgTable("vulnerability_release", (t) => ({
  id: t.uuid().defaultRandom().primaryKey(),
  // `${product}@${version}`
  key: t.text().notNull().unique(),
  releasedAt: t.timestamp({ withTimezone: true }),
  checkedAt: t.timestamp({ withTimezone: true }).notNull(),
}));

// Patches already sent to Telegram, so a patch whose CVEs arrive over two scans sends once.
export const VulnerabilityNotice = pgTable("vulnerability_notice", (t) => ({
  id: t.uuid().defaultRandom().primaryKey(),
  patchKey: t.text().notNull().unique(),
  sentAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
}));

// Each finished scan, for "Feeds read 12 min ago". Old rows are pruned.
export const VulnerabilityScan = pgTable("vulnerability_scan", (t) => ({
  id: t.uuid().defaultRandom().primaryKey(),
  finishedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
}));

// The visitor's previous visit, so the page can mark what arrived since. Visits less than 30 minutes apart are one.
export const VulnerabilityVisit = pgTable("vulnerability_visit", (t) => ({
  id: t.uuid().defaultRandom().primaryKey(),
  userId: t
    .text()
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  lastSeenAt: t.timestamp({ withTimezone: true }).notNull(),
  previousVisitAt: t.timestamp({ withTimezone: true }),
}));
