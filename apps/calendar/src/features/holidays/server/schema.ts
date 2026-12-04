import { integer, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { calendarSchema } from "~/features/calendars/server/schema";

// Public holidays from Nager.Date, kept per country and year. The rows are the same for everyone.
export const holiday = calendarSchema.table(
  "holiday",
  {
    country: text().notNull(),
    date: text().notNull(),
    name: text().notNull(),
    localName: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.country, table.date, table.name] })],
);

// When a country's year was last fetched. A year without a row has not been fetched yet.
export const holidayYear = calendarSchema.table(
  "holiday_year",
  {
    country: text().notNull(),
    year: integer().notNull(),
    fetchedAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.country, table.year] })],
);
