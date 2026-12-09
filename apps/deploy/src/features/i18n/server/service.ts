import type { Locale } from "~/features/i18n/locales";
import type { DbOrTx } from "~/platform/db";
import { inArray } from "drizzle-orm";
import { createFormat } from "~/features/i18n/format";
import { UserLocale } from "~/features/i18n/server/schema";
import "~/features/i18n/server/server-messages";
import { createTranslator } from "~/features/i18n/translator";

export async function saveUserLocale(
  db: DbOrTx,
  userId: string,
  locale: Locale,
) {
  await db
    .insert(UserLocale)
    .values({ userId, locale })
    .onConflictDoUpdate({ target: UserLocale.userId, set: { locale } });
}

// People who never picked a language get English e-mails.
export async function userLocales(db: DbOrTx, userIds: string[]) {
  if (userIds.length === 0) return new Map<string, Locale>();
  const rows = await db
    .select()
    .from(UserLocale)
    .where(inArray(UserLocale.userId, userIds));
  return new Map(rows.map((row) => [row.userId, row.locale]));
}

// Words and formats for an e-mail in one person's language.
export function emailLanguage(locale: Locale) {
  return { t: createTranslator(locale), format: createFormat(locale) };
}
