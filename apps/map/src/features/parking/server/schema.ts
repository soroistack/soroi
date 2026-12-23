import { doublePrecision, index, integer, text } from "drizzle-orm/pg-core";
import { mapSchema } from "~/features/places/server/schema";

// Public parking lots from the OpenStreetMap extract, filled by `pnpm data:places`.
// Lots marked private or for residents only are left out.
export const parking = mapSchema.table(
  "parking",
  {
    // OSM type and id, like "n123" or "w456".
    id: text().primaryKey(),
    // Often empty: most lots have no name.
    name: text().notNull().default(""),
    // OSM `parking`: "surface", "multi-storey", "underground", "street_side" or empty.
    kind: text().notNull().default(""),
    // "yes", "no" or empty when unknown.
    fee: text().notNull().default(""),
    capacity: integer(),
    // Empty for everyone, or "customers".
    access: text().notNull().default(""),
    lng: doublePrecision().notNull(),
    lat: doublePrecision().notNull(),
  },
  (table) => [index("parking_lat_lng").on(table.lat, table.lng)],
);
