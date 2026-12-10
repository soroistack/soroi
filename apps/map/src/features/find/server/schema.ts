import {
  boolean,
  doublePrecision,
  index,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { mapSchema } from "~/features/places/server/schema";

// Soroi Find: people share their live location with people they choose.
// Shares belong to the person, not to a workspace, like saved places.

// The owner's location is visible to the viewer. Each direction is its own row.
export const locationShare = mapSchema.table(
  "location_share",
  {
    ownerId: uuid().notNull(),
    viewerId: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.viewerId] }),
    index().on(table.viewerId),
  ],
);

// A one-time invite link. Only the SHA-256 of the code is stored.
export const shareInvite = mapSchema.table("share_invite", {
  id: text().primaryKey(),
  ownerId: uuid().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});

// The newest location of a person and their phone. No history is kept.
export const liveLocation = mapSchema.table("live_location", {
  userId: uuid().primaryKey(),
  paused: boolean().notNull().default(false),
  pushToken: text(),
  platform: text({ enum: ["ios", "android"] }),
  lng: doublePrecision(),
  lat: doublePrecision(),
  // Metres, as the phone reports it.
  accuracy: real(),
  // When the phone took the fix.
  fixedAt: timestamp({ withTimezone: true }),
  // When the person came to this spot: the first fix of a row of fixes close to each other.
  since: timestamp({ withTimezone: true }),
  // When the phone last said where it is, even when it had not moved.
  checkedAt: timestamp({ withTimezone: true }),
  source: text({ enum: ["move", "ping", "open"] }),
  battery: smallint(),
  // The last push that asked the phone for a fresh fix.
  pingedAt: timestamp({ withTimezone: true }),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
