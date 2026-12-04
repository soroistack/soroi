import type { DbOrTx } from "~/platform/db";
import { eq, sql } from "drizzle-orm";
import { DEFAULT_TIME_ZONE, isTimeZone } from "~/features/clock/zone";
import { person } from "~/features/people/server/schema";

export async function storedTimeZone(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ timeZone: person.timeZone })
    .from(person)
    .where(eq(person.userId, userId));
  return row?.timeZone ?? null;
}

// The browser's zone wins. Without one (MCP, API tokens) the last zone the browser reported is used.
export async function resolveTimeZone(
  db: DbOrTx,
  userId: string,
  browserZone: string | null | undefined,
) {
  const stored = await storedTimeZone(db, userId);
  if (browserZone && isTimeZone(browserZone)) {
    if (browserZone !== stored) {
      await db
        .insert(person)
        .values({ userId, timeZone: browserZone })
        .onConflictDoUpdate({
          target: person.userId,
          set: { timeZone: browserZone, updatedAt: sql`now()` },
        });
    }
    return browserZone;
  }
  return stored ?? DEFAULT_TIME_ZONE;
}
