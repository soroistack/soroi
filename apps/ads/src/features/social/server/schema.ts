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
import { SOCIAL_NETWORKS } from "~/features/social/network";
import { ITEM_KINDS, ITEM_STATUSES } from "~/features/social/social";
import { adsSchema } from "~/platform/ads-schema";

// The workspace's own accounts on the networks. Ads holds no login for them.
export const socialProfile = adsSchema.table(
  "social_profile",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    network: text({ enum: SOCIAL_NETWORKS }).notNull(),
    handle: text().notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex().on(table.workspaceId, table.network, table.handle)],
);

// What the agent looks for and how it writes, in the person's words.
export const socialBrief = adsSchema.table("social_brief", {
  workspaceId: uuid().primaryKey(),
  text: text().notNull(),
  updatedBy: uuid().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// What the person's desktop app does for the workspace, and when it last asked for work.
export const socialWorker = adsSchema.table("social_worker", {
  workspaceId: uuid().primaryKey(),
  // "HH:MM" on the clock of the computer. Null looks for threads only when a person asks.
  dailyAt: text(),
  requestedAt: timestamp({ withTimezone: true }),
  computer: text(),
  seenAt: timestamp({ withTimezone: true }),
});

// One round of an agent looking for threads. The steps show what it did, also while it works.
export const socialRun = adsSchema.table(
  "social_run",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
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

// A thread to answer or a post to publish. The agent posts only text that a person approved.
export const socialItem = adsSchema.table(
  "social_item",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    runId: uuid()
      .notNull()
      .references(() => socialRun.id, { onDelete: "cascade" }),
    kind: text({ enum: ITEM_KINDS }).notNull(),
    network: text({ enum: SOCIAL_NETWORKS }).notNull(),
    // The thread, null for a new post.
    url: text(),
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
