import type { Db } from "~/platform/db";
import { and, eq, inArray, lt, lte, ne, sql } from "drizzle-orm";
import { postJson, signatureHeaders } from "~/features/webhooks/server/deliver";
import { webhook, webhookDelivery } from "~/features/webhooks/server/schema";

// The wait after each failed attempt. After the last one the event is dropped: 7 attempts in about 9 hours.
const RETRY_DELAYS_MS = [
  10_000,
  60_000,
  5 * 60_000,
  30 * 60_000,
  2 * 3_600_000,
  6 * 3_600_000,
];
const BATCH = 20;
const KEEP_DAYS = 7;

// Takes due events and hides them for 2 minutes, so a slow round does not send them twice.
async function claimDue(db: Db) {
  const due = db
    .select({ id: webhookDelivery.id })
    .from(webhookDelivery)
    .where(
      and(
        eq(webhookDelivery.state, "pending"),
        lte(webhookDelivery.nextAttemptAt, sql`now()`),
      ),
    )
    .orderBy(webhookDelivery.nextAttemptAt)
    .limit(BATCH)
    .for("update", { skipLocked: true });
  return db
    .update(webhookDelivery)
    .set({
      nextAttemptAt: sql`now() + interval '2 minutes'`,
      attempts: sql`${webhookDelivery.attempts} + 1`,
    })
    .where(inArray(webhookDelivery.id, due))
    .returning();
}

/** Sends every due event once, signed. The id stays the same on a retry, so a receiver can skip repeats. */
export async function runDueDeliveries(db: Db) {
  const rows = await claimDue(db);
  if (!rows.length) return 0;
  const hooks = await db
    .select({ id: webhook.id, url: webhook.url, secret: webhook.secret })
    .from(webhook)
    .where(
      inArray(
        webhook.id,
        rows.map((row) => row.webhookId),
      ),
    );
  await Promise.all(
    rows.map(async (row) => {
      const hook = hooks.find((item) => item.id === row.webhookId);
      if (!hook) return;
      const body = JSON.stringify(row.payload);
      const result = await postJson(
        hook.url,
        body,
        signatureHeaders(hook.secret, row.id, body),
      );
      const delay = RETRY_DELAYS_MS[row.attempts - 1];
      await db
        .update(webhookDelivery)
        .set(
          result.ok
            ? { state: "delivered", lastError: null }
            : delay === undefined
              ? { state: "failed", lastError: result.error }
              : {
                  lastError: result.error,
                  nextAttemptAt: new Date(Date.now() + delay),
                },
        )
        .where(eq(webhookDelivery.id, row.id));
    }),
  );
  return rows.length;
}

export async function dropOldDeliveries(db: Db) {
  await db
    .delete(webhookDelivery)
    .where(
      and(
        ne(webhookDelivery.state, "pending"),
        lt(
          webhookDelivery.createdAt,
          new Date(Date.now() - KEEP_DAYS * 86_400_000),
        ),
      ),
    );
}
