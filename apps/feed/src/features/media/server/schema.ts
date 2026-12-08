import {
  boolean,
  index,
  integer,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { feedSchema } from "~/features/groups/server/schema";
import { post } from "~/features/posts/server/schema";

export const MEDIA_KINDS = ["image", "video"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

// An uploaded image or video. It has no post until the post is shared.
// server-plugins/media-purge.ts deletes files that never got a post.
export const media = feedSchema.table(
  "media",
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid().notNull(),
    postId: uuid().references(() => post.id, { onDelete: "set null" }),
    kind: text({ enum: MEDIA_KINDS }).notNull(),
    mime: text().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
    bytes: integer().notNull(),
    // A GIF or an animated WebP. The display copy stays animated.
    animated: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.postId), index().on(table.ownerId)],
);
