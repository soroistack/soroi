import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { sendSchema } from "~/platform/send-schema";

export const KEY_ACCESS = ["send", "full"] as const;
export type KeyAccess = (typeof KEY_ACCESS)[number];

export const apiKey = sendSchema.table(
  "api_key",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    // sha256 of the key. The key itself is shown once and never stored.
    hash: text().notNull().unique(),
    // The first characters, so people can tell keys apart.
    start: text().notNull(),
    access: text({ enum: KEY_ACCESS }).notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index().on(table.workspaceId)],
);

export type ApiKeyRow = typeof apiKey.$inferSelect;
