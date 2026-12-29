import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const gamesSchema = pgSchema("games");

// The name a person picked for the leaderboards. User ids point at Soroi Account's "auth" schema, without foreign keys.
export const player = gamesSchema.table("player", {
  userId: uuid().primaryKey(),
  name: text().notNull(),
});

// The best run of a person on a track. Times of other rules are kept, but never compared.
export const run = gamesSchema.table(
  "run",
  {
    id: uuid()
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid()
      .notNull()
      .references(() => player.userId),
    game: text().notNull(),
    track: text().notNull(),
    rules: integer().notNull(),
    timeMs: integer().notNull(),
    // The whole run as the game writes it, so it can be checked and shown again.
    inputs: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.userId, table.game, table.track, table.rules),
    index().on(table.game, table.track, table.rules, table.timeMs),
  ],
);
