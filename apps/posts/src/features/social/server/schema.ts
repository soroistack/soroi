import type { RunStep } from "~/features/social/social";
import {
  boolean,
  index,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { postsSchema } from "~/features/posts/server/schema";
import { SOCIAL_NETWORKS } from "~/features/social/network";
import { ITEM_STATUSES } from "~/features/social/social";

// What the workspace speaks for. Each brand has its own accounts and its own window with logins in Rove.
export const socialBrand = postsSchema.table(
  "social_brand",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    // Rove keeps the brand's logins under this name, so it never changes.
    space: text().notNull(),
    // What the agent looks for and how it writes, in the person's words.
    brief: text().notNull().default(""),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex().on(table.workspaceId, table.space)],
);

const brandId = () =>
  uuid()
    .notNull()
    .references(() => socialBrand.id, { onDelete: "cascade" });

// The account a brand uses on a network. Posts holds no login for it.
export const socialProfile = postsSchema.table(
  "social_profile",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    brandId: brandId(),
    network: text({ enum: SOCIAL_NETWORKS }).notNull(),
    handle: text().notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex().on(table.brandId, table.network),
    uniqueIndex().on(table.workspaceId, table.network, table.handle),
  ],
);

// What the person's desktop app does for the workspace, and when it last asked for work.
export const socialWorker = postsSchema.table("social_worker", {
  workspaceId: uuid().primaryKey(),
  // "HH:MM" on the clock of the computer. Null looks for threads only when a person asks.
  dailyAt: text(),
  requestedAt: timestamp({ withTimezone: true }),
  computer: text(),
  seenAt: timestamp({ withTimezone: true }),
});

// One round of an agent looking for threads. The steps show what it did, also while it works.
export const socialRun = postsSchema.table(
  "social_run",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    brandId: brandId(),
    agentName: text().notNull(),
    startedBy: uuid().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    activeAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp({ withTimezone: true }),
    failed: boolean().notNull().default(false),
    summary: text().notNull().default(""),
    steps: jsonb().$type<RunStep[]>().notNull().default([]),
  },
  (table) => [index().on(table.workspaceId, table.startedAt)],
);

// A thread to answer. The answer goes out only when a person presses Enter.
export const socialItem = postsSchema.table(
  "social_item",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    brandId: brandId(),
    runId: uuid()
      .notNull()
      .references(() => socialRun.id, { onDelete: "cascade" }),
    network: text({ enum: SOCIAL_NETWORKS }).notNull(),
    // The brand's account when the person approved the text. It goes out from no other one.
    handle: text(),
    // The thread.
    url: text().notNull(),
    title: text().notNull(),
    why: text().notNull(),
    draft: text().notNull().default(""),
    // The text the person approved or sent. The agent compares it with the draft to learn their voice.
    sentText: text(),
    status: text({ enum: ITEM_STATUSES }).notNull().default("waiting"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    decidedBy: uuid(),
    decidedAt: timestamp({ withTimezone: true }),
    postingAt: timestamp({ withTimezone: true }),
    // Where the sent text is on the network.
    sentUrl: text(),
    error: text(),
  },
  (table) => [
    uniqueIndex().on(table.workspaceId, table.url),
    index().on(table.workspaceId, table.status, table.createdAt),
  ],
);
