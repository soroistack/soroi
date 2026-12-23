import type { PostResult } from "~/features/webhooks/server/deliver";
import type { Db } from "~/platform/db";
import { and, eq, inArray, lt, lte, ne, sql } from "drizzle-orm";
import { postJson, signatureHeaders } from "~/features/webhooks/server/deliver";
import { webhook, webhookDelivery } from "~/features/webhooks/server/schema";

// The wait after each failed attempt. After the last one the event is dropped: 7 attempts in about 9 hours.
export const RETRY_DELAYS_MS = [
  10_000,
  60_000,
  5 * 60_000,
  30 * 60_000,
  2 * 3_600_000,
  6 * 3_600_000,
];
const BATCH = 20;
const POLL_MS = 15_000;
const KEEP_DAYS = 7;

type HookTarget = Pick<typeof webhook.$inferSelect, "id" | "url" | "secret">;

function statusText(result: PostResult) {
  const at = new Date().toISOString();
  return result.ok ? `${at} HTTP ${result.status}` : `${at} ${result.error}`;
}

/** Sends one signed event now. The id stays the same on every retry, so a receiver can skip repeats. */
export async function sendNow(
  db: Db,
  hook: HookTarget,
  payload: unknown,
  id: string,
) {
  const body = JSON.stringify(payload);
  const result = await postJson(
    hook.url ?? "",
    body,
    signatureHeaders(hook.secret, id, body),
  );
  await db
    .update(webhook)
    .set({
      lastStatus: statusText(result),
      ...(result.ok ? { lastUsedAt: new Date() } : {}),
    })
    .where(eq(webhook.id, hook.id));
  return result;
}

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
    .set({ nextAttemptAt: sql`now() + interval '2 minutes'` })
    .where(inArray(webhookDelivery.id, due))
    .returning();
}

/** Sends every due event once. Returns how many it tried. */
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
      const result = await sendNow(db, hook, row.payload, row.id);
      const attempts = row.attempts + 1;
      const delay = RETRY_DELAYS_MS[attempts - 1];
      await db
        .update(webhookDelivery)
        .set(
          result.ok
            ? { state: "delivered", attempts, lastError: null }
            : delay === undefined
              ? { state: "failed", attempts, lastError: result.error }
              : {
                  attempts,
                  lastError: result.error,
                  nextAttemptAt: new Date(Date.now() + delay),
                },
        )
        .where(eq(webhookDelivery.id, row.id));
    }),
  );
  return rows.length;
}

async function dropOld(db: Db) {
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

// One loop per process. It lives on globalThis, so dev reloads keep one.
type Loop = { timer?: NodeJS.Timeout; running: boolean; again: boolean };
const store = globalThis as { chatWebhookLoop?: Loop };
const loop = (store.chatWebhookLoop ??= { running: false, again: false });

async function tick(db: Db) {
  if (loop.running) {
    loop.again = true;
    return;
  }
  loop.running = true;
  try {
    do {
      loop.again = false;
      while ((await runDueDeliveries(db)) === BATCH);
    } while (loop.again);
    await dropOld(db);
  } catch (error) {
    console.error("Webhook deliveries failed", error);
  } finally {
    loop.running = false;
  }
}

/** Starts the poll that sends due events and retries. Safe to call often. */
export function startDeliveryWorker(db: Db) {
  if (loop.timer) return;
  loop.timer = setInterval(() => void tick(db), POLL_MS);
  loop.timer.unref();
  void tick(db);
}

/** Sends new events now instead of at the next poll. */
export function wakeDeliveries(db: Db) {
  startDeliveryWorker(db);
  setImmediate(() => void tick(db));
}
