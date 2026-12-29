import type { RunStep } from "~/features/social/social";
import {
  boolean,
  customType,
  index,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { post, postsSchema } from "~/features/posts/server/schema";
import { SOCIAL_NETWORKS } from "~/features/social/network";
import { ITEM_KINDS, ITEM_STATUSES } from "~/features/social/social";

// The workspace's own accounts on the networks. Posts holds no login for them.
export const socialProfile = postsSchema.table(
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
export const socialBrief = postsSchema.table("social_brief", {
  workspaceId: uuid().primaryKey(),
  text: text().notNull(),
  updatedBy: uuid().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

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

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// The PNG of a post, made in the browser when the person queues it. The posts of one size share it.
export const socialPicture = postsSchema.table("social_picture", {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid().notNull(),
  data: bytea().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// A thread to answer or a post to publish. It goes out only when a person presses Enter.
export const socialItem = postsSchema.table(
  "social_item",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    // The run that found it. Null when a person queued a post.
    runId: uuid().references(() => socialRun.id, { onDelete: "cascade" }),
    postId: uuid().references(() => post.id, { onDelete: "set null" }),
    pictureId: uuid().references(() => socialPicture.id, {
      onDelete: "set null",
    }),
    // The account a post goes out from. Null uses the one that is signed in.
    handle: text(),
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
    index().on(table.postId),
  ],
);
