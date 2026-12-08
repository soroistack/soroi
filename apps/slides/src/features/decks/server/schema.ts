import type { SceneElement } from "~/features/decks/scene";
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
    // Excalidraw elements. Frames are the slides.
    elements: jsonb().$type<SceneElement[]>().notNull().default([]),
    // Frame ids in slide order.
    slideOrder: jsonb().$type<string[]>().notNull().default([]),
    // Plain text of the elements, for search.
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

// Images on the canvas. The id is Excalidraw's file id, unique within a deck.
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
