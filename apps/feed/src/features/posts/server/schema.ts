import { index, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { feedSchema, group } from "~/features/groups/server/schema";
import { link } from "~/features/links/server/schema";
import { REACTION_CHOICES } from "~/features/posts/reactions";

// A post holds a caption and one link or one uploaded file (media.postId).
export const post = feedSchema.table(
  "post",
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: uuid().notNull(),
    text: text().notNull().default(""),
    linkId: uuid().references(() => link.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.createdAt, table.id),
    index().on(table.authorId),
  ],
);

// The groups a post went to. Only their members see the post.
export const postGroup = feedSchema.table(
  "post_group",
  {
    postId: uuid()
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    groupId: uuid()
      .notNull()
      .references(() => group.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.groupId] }),
    index().on(table.groupId),
  ],
);

export const REACTIONS = REACTION_CHOICES;
export type Reaction = (typeof REACTIONS)[number];

export const reaction = feedSchema.table(
  "reaction",
  {
    postId: uuid()
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    emoji: text({ enum: REACTIONS }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.userId, table.emoji] }),
  ],
);

export const comment = feedSchema.table(
  "comment",
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid()
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    authorId: uuid().notNull(),
    text: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.postId, table.createdAt)],
);
