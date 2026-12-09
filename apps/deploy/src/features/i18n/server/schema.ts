import { pgTable } from "drizzle-orm/pg-core";
import { LOCALES } from "~/features/i18n/locales";

const LOCALE_CODES = LOCALES.map((locale) => locale.code) as [
  (typeof LOCALES)[number]["code"],
  ...(typeof LOCALES)[number]["code"][],
];

// The language a person picked in Deploy. E-mails to them use it; pages read the cookie instead.
export const UserLocale = pgTable("user_locale", (t) => ({
  userId: t.text().primaryKey(),
  locale: t.text({ enum: LOCALE_CODES }).notNull(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}));
