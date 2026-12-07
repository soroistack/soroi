import { index, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { media, photosSchema } from "~/features/media/server/schema";

// What a person the album is shared with may do: look, or also add their own photos.
export const shareLevel = photosSchema.enum("share_level", ["view", "add"]);

export const album = photosSchema.table(
  "album",
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid().notNull(),
    title: text().notNull(),
    coverId: uuid().references(() => media.id, { onDelete: "set null" }),
    // Anyone with the link sees the album, without signing in. Null when the link is off.
    shareToken: text().unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("album_owner_idx").on(table.ownerId)],
);

export const albumItem = photosSchema.table(
  "album_item",
  {
    albumId: uuid()
      .notNull()
      .references(() => album.id, { onDelete: "cascade" }),
    mediaId: uuid()
      .notNull()
      .references(() => media.id, { onDelete: "cascade" }),
    addedBy: uuid().notNull(),
    addedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.albumId, table.mediaId] }),
    index("album_item_media_idx").on(table.mediaId),
  ],
);

// Someone other than the owner sees an album only through their own share row.
export const albumShare = photosSchema.table(
  "album_share",
  {
    albumId: uuid()
      .notNull()
      .references(() => album.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    level: shareLevel().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.albumId, table.userId] }),
    index("album_share_user_idx").on(table.userId),
  ],
);
