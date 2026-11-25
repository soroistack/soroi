import { randomBytes } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { dailySalt } from "~/features/ingest/server/schema";
import { utcDay } from "~/features/ingest/server/visitor-id";
import { db } from "~/platform/db";

let cached: { day: string; salt: string } | null = null;

export async function saltFor(at: Date) {
  const day = utcDay(at);
  if (cached?.day === day) return cached.salt;
  await db
    .insert(dailySalt)
    .values({ day, salt: randomBytes(32).toString("base64url") })
    .onConflictDoNothing();
  await db.delete(dailySalt).where(lt(dailySalt.day, day));
  // Another process may have written today's salt first, so read it back.
  const [row] = await db.select().from(dailySalt).where(eq(dailySalt.day, day));
  if (!row) throw new Error("Daily salt is missing");
  cached = { day, salt: row.salt };
  return row.salt;
}
