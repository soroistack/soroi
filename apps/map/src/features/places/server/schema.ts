import { sql } from "drizzle-orm";
import {
  doublePrecision,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const mapSchema = pgSchema("map");

// The search index, built from the OpenStreetMap extract by `pnpm data:places`.
// It is the same for everyone: places are not workspace data.
export const place = mapSchema.table(
  "place",
  {
    // OSM type and id, like "n123" or "w456".
    id: text().primaryKey(),
    name: text().notNull(),
    // What the place is: "city", "street", "address", or an OSM value like "cafe".
    kind: text().notNull(),
    // Street address, or empty.
    address: text().notNull().default(""),
    // The settlement the place lies in, or empty.
    area: text().notNull().default(""),
    lng: doublePrecision().notNull(),
    lat: doublePrecision().notNull(),
    // Higher ranks win among equally good matches: cities before streets before addresses.
    rank: integer().notNull(),
    // Normalized name, address and area. See normalizeSearch.
    search: text().notNull(),
  },
  (table) => [
    index("place_search_trgm").using("gin", sql`${table.search} gin_trgm_ops`),
    index("place_lat_lng").on(table.lat, table.lng),
  ],
);

export type Place = typeof place.$inferSelect;

// Which data file each import loaded last, so a release loads a file only once.
export const dataImport = mapSchema.table("data_import", {
  // "places" for map.place and map.parking.
  name: text().primaryKey(),
  // SHA-256 of the loaded files.
  stamp: text().notNull(),
  importedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
