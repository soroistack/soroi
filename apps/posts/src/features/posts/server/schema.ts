import type { CopyInput, CopyPoint } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import {
  bigint,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// The suite apps share one database. Posts keeps its tables in its own schema.
export const postsSchema = pgSchema("posts");

// Workspace and user ids point at Soroi Account's "auth" schema, without foreign keys.
export const post = postsSchema.table(
  "post",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    title: text().notNull(),
    // The product or company name that shows on the post.
    brand: text().notNull().default(""),
    brief: text().notNull().default(""),
    link: text().notNull().default(""),
    // The design language the post renders in. Null renders each design as it is.
    languageId: uuid(),
    pickedDesignId: uuid(),
    pickedCopyId: uuid(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId, table.updatedAt)],
);

export const design = postsSchema.table(
  "design",
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid()
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    // The design this one was iterated from.
    parentId: uuid(),
    // Designs made in one AI call share a round. The newest round shows first.
    round: integer().notNull(),
    spec: jsonb().$type<DesignSpec>().notNull(),
    // The instruction that made this round, e.g. "darker, more serious".
    instruction: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.postId, table.round)],
);

export const copy = postsSchema.table(
  "copy",
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid()
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    headline: text().notNull(),
    body: text().notNull().default(""),
    cta: text().notNull(),
    kicker: text().notNull().default(""),
    points: jsonb().$type<CopyPoint[]>().notNull().default([]),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.postId)],
);

// Undo and redo steps of a design, kept on the server so they outlive the editor page.
// A step holds the design, and the copy if the step changed it, as it was before the change.
export const designStep = postsSchema.table(
  "design_step",
  {
    id: uuid().primaryKey().defaultRandom(),
    designId: uuid()
      .notNull()
      .references(() => design.id, { onDelete: "cascade" }),
    stack: text({ enum: ["undo", "redo"] }).notNull(),
    // Orders the steps of a stack. The highest is the next to apply.
    seq: bigint({ mode: "number" }).generatedAlwaysAsIdentity(),
    spec: jsonb().$type<DesignSpec>().notNull(),
    copyId: uuid().references(() => copy.id, { onDelete: "set null" }),
    copy: jsonb().$type<CopyInput>(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.designId, table.stack, table.seq)],
);

// Personal tokens for MCP clients. A token acts as its owner in its workspace. Only the hash is stored.
export const apiToken = postsSchema.table("api_token", {
  id: uuid().primaryKey().defaultRandom(),
  userId: uuid().notNull(),
  workspaceId: uuid().notNull(),
  name: text().notNull(),
  tokenHash: text().notNull().unique(),
  prefix: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp({ withTimezone: true }),
  revokedAt: timestamp({ withTimezone: true }),
});
