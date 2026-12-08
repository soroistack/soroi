import { boolean, integer, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { feedSchema } from "~/features/groups/server/schema";

export const PROVIDERS = [
  "youtube",
  "tiktok",
  "instagram",
  "x",
  "reddit",
  "web",
] as const;
export type Provider = (typeof PROVIDERS)[number];

// The preview card of a pasted link. One row per link, shared by every post with it.
// The picture is copied to MEDIA_DIR, so cards keep working when the site's image links expire.
export const link = feedSchema.table("link", {
  id: uuid().primaryKey().defaultRandom(),
  url: text().notNull().unique(),
  provider: text({ enum: PROVIDERS }).notNull(),
  title: text(),
  description: text(),
  siteName: text(),
  author: text(),
  imageWidth: integer(),
  imageHeight: integer(),
  // True when the site has a playable video, so the card shows a play mark.
  isVideo: boolean().notNull().default(false),
  fetchedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
