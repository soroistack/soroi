import type { DbOrTx } from "~/platform/db";
import { count, gte, inArray, sql } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { SUPERADMIN_EMAIL } from "~/features/accounts/server/superadmin";

const DAY_MS = 86_400_000;

export async function getUserEmails(db: DbOrTx, userIds: string[]) {
  if (userIds.length === 0) return new Map<string, string>();
  const rows = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(inArray(user.id, userIds));
  return new Map(rows.map((row) => [row.id, row.email]));
}

function utcDay(at: Date) {
  return at.toISOString().slice(0, 10);
}

// Superadmin view: all users and the sign-ups of the last 30 UTC days, oldest day first.
export async function signupStats(db: DbOrTx, now = new Date()) {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const days = Array.from({ length: 30 }, (_, index) =>
    utcDay(new Date(today - (29 - index) * DAY_MS)),
  );
  const day = sql<string>`to_char(${user.createdAt}, 'YYYY-MM-DD')`;
  const [totalRow] = await db.select({ total: count() }).from(user);
  const rows = await db
    .select({ day, total: count() })
    .from(user)
    .where(gte(user.createdAt, new Date(today - 29 * DAY_MS)))
    .groupBy(day);
  const byDay = new Map(rows.map((row) => [row.day, row.total]));
  const daily = days.map((entry) => byDay.get(entry) ?? 0);
  return {
    total: totalRow?.total ?? 0,
    last7Days: daily.slice(-7).reduce((sum, value) => sum + value, 0),
    last30Days: daily.reduce((sum, value) => sum + value, 0),
    daily,
  };
}

// Unlike superadminAccess, a password login counts: callers only show read-only facts.
export function isPlatformOwner(user: {
  email: string;
  emailVerified: boolean;
}) {
  return user.emailVerified && user.email.toLowerCase() === SUPERADMIN_EMAIL;
}

export async function includesPlatformOwner(db: DbOrTx, userIds: string[]) {
  if (userIds.length === 0) return false;
  const rows = await db
    .select({ email: user.email, emailVerified: user.emailVerified })
    .from(user)
    .where(inArray(user.id, userIds));
  return rows.some(isPlatformOwner);
}
