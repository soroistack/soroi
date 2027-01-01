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

export const socialBrand = postsSchema.table(
  "social_brand",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    space: text().notNull(),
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

export const socialWorker = postsSchema.table("social_worker", {
  workspaceId: uuid().primaryKey(),
  dailyAt: text(),
  requestedAt: timestamp({ withTimezone: true }),
  computer: text(),
  seenAt: timestamp({ withTimezone: true }),
});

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
    handle: text(),
    url: text().notNull(),
    title: text().notNull(),
    why: text().notNull(),
    draft: text().notNull().default(""),
    sentText: text(),
    status: text({ enum: ITEM_STATUSES }).notNull().default("waiting"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    decidedBy: uuid(),
    decidedAt: timestamp({ withTimezone: true }),
    postingAt: timestamp({ withTimezone: true }),
    sentUrl: text(),
    error: text(),
  },
  (table) => [
    uniqueIndex().on(table.workspaceId, table.url),
    index().on(table.workspaceId, table.status, table.createdAt),
  ],
);
