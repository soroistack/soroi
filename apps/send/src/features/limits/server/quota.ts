import type { DbOrTx } from "~/platform/db";
import { lt, sql } from "drizzle-orm";
import { apiError } from "~/features/api/server/api-error";
import { rateWindow } from "~/features/limits/server/schema";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

// Counted in recipients, because SES counts them and one e-mail can have 50.
export const LIMITS = {
  key: { minute: 200, day: 5_000 },
  workspace: { minute: 500, day: 20_000 },
} as const;

async function take(
  tx: DbOrTx,
  who: "key" | "workspace",
  id: string,
  window: "minute" | "day",
  recipients: number,
) {
  const limit = LIMITS[who][window];
  const length = window === "minute" ? MINUTE_MS : DAY_MS;
  const now = Date.now();
  const startedAt = new Date(now - (now % length));
  const [row] =
    recipients > limit
      ? []
      : await tx
          .insert(rateWindow)
          .values({
            bucket: `${who}:${id}:${window}`,
            startedAt,
            used: recipients,
          })
          .onConflictDoUpdate({
            target: [rateWindow.bucket, rateWindow.startedAt],
            set: { used: sql`${rateWindow.used} + ${recipients}` },
            setWhere: sql`${rateWindow.used} + ${recipients} <= ${limit}`,
          })
          .returning();
  if (row) return;
  throw apiError(
    429,
    window === "minute" ? "rate_limit_exceeded" : "daily_quota_exceeded",
    `${who === "key" ? "An API key" : "A workspace"} sends to at most ${limit} recipients a ${window}.`,
    Math.ceil((startedAt.getTime() + length - now) / 1000),
  );
}

/**
 * Counts recipients against the limits of the key and the workspace. Run it in the
 * transaction that adds the e-mails: a refusal throws, and the rollback gives the count back.
 */
export async function takeQuota(
  tx: DbOrTx,
  caller: { workspaceId: string; keyId: string | null },
  recipients: number,
) {
  if (caller.keyId) {
    await take(tx, "key", caller.keyId, "minute", recipients);
    await take(tx, "key", caller.keyId, "day", recipients);
  }
  await take(tx, "workspace", caller.workspaceId, "minute", recipients);
  await take(tx, "workspace", caller.workspaceId, "day", recipients);
}

export async function dropOldWindows(db: DbOrTx) {
  await db
    .delete(rateWindow)
    .where(lt(rateWindow.startedAt, new Date(Date.now() - 2 * DAY_MS)));
}
