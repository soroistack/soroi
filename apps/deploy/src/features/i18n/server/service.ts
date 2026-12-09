import type { Locale } from "~/features/i18n/locales";
import type { DbOrTx } from "~/platform/db";
import { inArray } from "drizzle-orm";
import { UserLocale } from "~/features/i18n/server/schema";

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
