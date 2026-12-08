import type { ChangeValue } from "~/features/changes/change";
import { index, jsonb, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { adAccount } from "~/features/accounts/server/schema";
import { CHANGE_KINDS, CHANGE_STATUSES } from "~/features/changes/change";
import { adsSchema } from "~/platform/ads-schema";

// Every change to a campaign. A change from the app is applied at once. A change from an agent
// waits as "proposed" until a member approves it, so an agent never spends money alone.
export const change = adsSchema.table(
  "change",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    accountId: uuid()
      .notNull()
      .references(() => adAccount.id, { onDelete: "cascade" }),
    // The platform's campaign id, and its name when the change was made. A waiting boost holds
    // the page post's id until it is approved and the campaign exists.
    campaignId: text().notNull(),
    campaignName: text().notNull(),
    kind: text({ enum: CHANGE_KINDS }).notNull(),
    before: jsonb().$type<ChangeValue>(),
    after: jsonb().$type<ChangeValue>().notNull(),
    reason: text().notNull().default(""),
    status: text({ enum: CHANGE_STATUSES }).notNull(),
    // The agent's client name for a proposal, e.g. "Claude Code". Null for a change from the app.
    agentName: text(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    decidedBy: uuid(),
    decidedAt: timestamp({ withTimezone: true }),
    error: text(),
  },
  (table) => [index().on(table.workspaceId, table.status, table.createdAt)],
);
