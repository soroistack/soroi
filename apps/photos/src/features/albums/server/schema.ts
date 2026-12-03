import { index, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { media, photosSchema } from "~/features/media/server/schema";

export const albumAccess = photosSchema.enum("album_access", [
  "none",
  "view",
  "add",
]);

export const album = photosSchema.table(
  "album",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    ownerId: uuid().notNull(),
    title: text().notNull(),
    coverId: uuid().references(() => media.id, { onDelete: "set null" }),
    // What the other members of the workspace may do: nothing, look, or add their own photos.
    workspaceAccess: albumAccess().notNull().default("none"),
    // Anyone with the link sees the album, without signing in. Null when the link is off.
    shareToken: text().unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("album_workspace_idx").on(table.workspaceId)],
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
