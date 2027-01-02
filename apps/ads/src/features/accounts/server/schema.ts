import {
  boolean,
  index,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { googleLogin } from "~/features/google/server/schema";
import { PLATFORMS } from "~/features/platforms/platform";
import { adsSchema } from "~/platform/ads-schema";

// Exported so drizzle-kit creates the schema in the first migration.
export { adsSchema };

// A Google Ads or Meta ad account connected to a workspace.
// Workspace and user ids point at Soroi Account's "auth" schema, without foreign keys.
export const adAccount = adsSchema.table(
  "account",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    platform: text({ enum: PLATFORMS }).notNull(),
    // The platform's own account id, e.g. "123-456-7890" or "act_1234".
    externalId: text().notNull(),
    name: text().notNull(),
    currency: text().notNull(),
    // The platforms count days in the account's zone, so Ads does too.
    timeZone: text().notNull(),
    // A demo account lives in Ads' mock platform. Only the seed and the tests make them.
    demo: boolean().notNull().default(true),
    googleLoginId: uuid().references(() => googleLogin.id),
    loginCustomerId: text(),
    connectedBy: uuid().notNull(),
    connectedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex().on(table.workspaceId, table.platform, table.externalId),
    index().on(table.workspaceId),
  ],
);

export type AdAccount = typeof adAccount.$inferSelect;
