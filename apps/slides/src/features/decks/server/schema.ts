import type { DeckLook, Slide } from "~/features/decks/deck";
import {
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// The suite apps share one database. Slides keeps its tables in its own schema.
export const slidesSchema = pgSchema("slides");

// Workspace and user ids point at Soroi Account's "auth" schema, without foreign keys.
export const deck = slidesSchema.table(
  "deck",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    title: text().notNull().default(""),
    // The slides in order. Each is a kind plus its content (features/decks/deck.ts).
    slides: jsonb().$type<Slide[]>().notNull().default([]),
    look: jsonb()
      .$type<DeckLook>()
      .notNull()
      .default({ theme: "light", accent: "blue" }),
    // Plain text of the slides, for search.
    text: text().notNull().default(""),
    // Goes up by one on every change, so an open editor asks only "anything new?".
    revision: integer().notNull().default(0),
    // Set while the deck has a public link.
    shareId: text().unique(),
    createdBy: uuid().notNull(),
    updatedBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId, table.updatedAt)],
);

// Pictures uploaded in the editor. Slides point at them as /files/<deck id>/<id>.
export const deckFile = slidesSchema.table(
  "file",
  {
    deckId: uuid()
      .notNull()
      .references(() => deck.id, { onDelete: "cascade" }),
    id: text().notNull(),
    mimeType: text().notNull(),
    dataUrl: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.deckId, table.id] })],
);
