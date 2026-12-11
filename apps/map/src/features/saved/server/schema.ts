import {
  doublePrecision,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { mapSchema } from "~/features/places/server/schema";

// A person's home and work. They belong to the person, not to a workspace, so they stay
// the same in every workspace.
export const savedPlace = mapSchema.table(
  "saved_place",
  {
    userId: text().notNull(),
    kind: text({ enum: ["home", "work"] }).notNull(),
    // A place id ("w123") or coordinates ("24.75,59.43"), as stops use them.
    ref: text().notNull(),
    name: text().notNull(),
    lng: doublePrecision().notNull(),
    lat: doublePrecision().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind] })],
);

export type SavedPlace = typeof savedPlace.$inferSelect;
