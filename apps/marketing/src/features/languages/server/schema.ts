import type { BodyFontId, FontId } from "~/features/designs/spec";
import type { LanguageColors } from "~/features/languages/language";
import {
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { marketingSchema } from "~/features/posts/server/schema";

export const language = marketingSchema.table(
  "language",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    colors: jsonb().$type<LanguageColors>().notNull(),
    headlineFont: text().$type<FontId>().notNull(),
    bodyFont: text().$type<BodyFontId>().notNull(),
    radius: integer().notNull(),
    footer: text().notNull().default(""),
    voice: text().notNull().default(""),
    rules: text().notNull().default(""),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.workspaceId)],
);
