import type { Stored } from "@soroi/encryption";
import { text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { adsSchema } from "~/platform/ads-schema";

export const googleLogin = adsSchema.table(
  "google_login",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    email: text().notNull(),
    refreshToken: text().$type<Stored<string>>().notNull(),
    lostAt: timestamp({ withTimezone: true }),
  },
  (table) => [uniqueIndex().on(table.workspaceId, table.email)],
);

export type GoogleLogin = typeof googleLogin.$inferSelect;
