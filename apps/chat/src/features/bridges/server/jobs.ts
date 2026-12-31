import type { Target } from "~/features/bridges/server/adapter";
import type { message } from "~/features/messages/server/schema";
import type { Db, DbOrTx } from "~/platform/db";
import { and, eq, inArray, lte, ne, sql } from "drizzle-orm";
import { adapterOf } from "~/features/bridges/server/adapters";
import { bridge, bridgeBot, bridgeJob } from "~/features/bridges/server/schema";
import { syncMessage } from "~/features/bridges/server/sync-message";

// The wait after each failed attempt. After the last one the message is given up.
export const RETRY_DELAYS_MS = [5_000, 30_000, 2 * 60_000, 10 * 60_000];
const POLL_MS = 5_000;

type MessageRow = typeof message.$inferSelect;

/**
 * Queues a new, edited or deleted message for every outside channel linked to its channel, in the
 * same transaction. A message from outside goes to the other links, never back where it came from.
 * Posts from incoming webhooks stay in Chat: a tool that copies them outside and back would loop.
 */
export async function queueBridgeJobs(
  tx: DbOrTx,
  row: Pick<MessageRow, "id" | "channelId" | "authorId" | "botName" | "via">,
) {
  if (row.botName && !row.via) return 0;
  const links = await tx
    .select({ id: bridge.id })
    .from(bridge)
    .where(
      and(eq(bridge.channelId, row.channelId), ne(bridge.id, row.authorId)),
    );
  if (links.length)
    await tx
      .insert(bridgeJob)
      .values(links.map((link) => ({ bridgeId: link.id, messageId: row.id })));
  return links.length;
}

// The oldest job of each link, if it is due. Taking only the oldest keeps the messages in order.
// A claimed job hides for 2 minutes, so a second process does not send it too.
async function claimDue(db: Db) {
  const heads = db
    .select({ seq: sql`min(${bridgeJob.seq})` })
    .from(bridgeJob)
    .groupBy(bridgeJob.bridgeId);
  const due = db
    .select({ seq: bridgeJob.seq })
    .from(bridgeJob)
    .where(
      and(
        inArray(bridgeJob.seq, heads),
        lte(bridgeJob.nextAttemptAt, sql`now()`),
      ),
    )
    .for("update", { skipLocked: true });
  return db
    .update(bridgeJob)
    .set({ nextAttemptAt: sql`now() + interval '2 minutes'` })
    .where(inArray(bridgeJob.seq, due))
    .returning();
}

async function runJob(db: Db, job: typeof bridgeJob.$inferSelect) {
  const [target]: Target[] = await db
    .select({ link: bridge, bot: bridgeBot })
    .from(bridge)
    .innerJoin(bridgeBot, eq(bridgeBot.id, bridge.botId))
    .where(eq(bridge.id, job.bridgeId));
  if (!target) return;
  // Later jobs of the same message are done too: the message goes out as it is now.
  const same = await db
    .select({ seq: bridgeJob.seq })
    .from(bridgeJob)
    .where(
      and(
        eq(bridgeJob.bridgeId, job.bridgeId),
        eq(bridgeJob.messageId, job.messageId),
      ),
    );
  const result = await syncMessage(
    db,
    adapterOf(target.bot.service),
    target,
    job.messageId,
  ).catch((error: unknown) => {
    console.error("Bridge job failed", error);
    return {
      ok: false as const,
      error: "Could not send a message.",
      retryAfterMs: undefined,
      permanent: undefined,
    };
  });
  if (!result.ok && result.retryAfterMs) {
    await db
      .update(bridgeJob)
      .set({ nextAttemptAt: new Date(Date.now() + result.retryAfterMs) })
      .where(eq(bridgeJob.seq, job.seq));
    setTimeout(() => wakeBridges(db), result.retryAfterMs).unref();
    return;
  }
  const lastError = result.ok ? null : result.error;
  if (target.link.lastError !== lastError)
    await db
      .update(bridge)
      .set({ lastError })
      .where(eq(bridge.id, target.link.id));
  const delay = RETRY_DELAYS_MS[job.attempts];
  if (!result.ok && !result.permanent && delay !== undefined) {
    await db
      .update(bridgeJob)
      .set({
        attempts: job.attempts + 1,
        nextAttemptAt: new Date(Date.now() + delay),
      })
      .where(eq(bridgeJob.seq, job.seq));
    return;
  }
  await db.delete(bridgeJob).where(
    inArray(
      bridgeJob.seq,
      same.map((row) => row.seq),
    ),
  );
}

/** Runs the due job of every link once. Returns how many it tried. */
export async function runDueJobs(db: Db) {
  const jobs = await claimDue(db);
  await Promise.all(jobs.map((job) => runJob(db, job)));
  return jobs.length;
}

// One loop per process. It lives on globalThis, so dev reloads keep one.
type Loop = { timer?: NodeJS.Timeout; running: boolean; again: boolean };
const store = globalThis as { chatBridgeLoop?: Loop };
const loop = (store.chatBridgeLoop ??= { running: false, again: false });

async function tick(db: Db) {
  if (loop.running) {
    loop.again = true;
    return;
  }
  loop.running = true;
  try {
    do {
      loop.again = false;
      while (await runDueJobs(db));
    } while (loop.again);
  } catch (error) {
    console.error("Bridge jobs failed", error);
  } finally {
    loop.running = false;
  }
}

/** Starts the poll that sends due messages and retries. Safe to call often. */
export function startBridgeWorker(db: Db) {
  if (loop.timer) return;
  loop.timer = setInterval(() => void tick(db), POLL_MS);
  loop.timer.unref();
}

/** Sends new messages now instead of at the next poll. */
export function wakeBridges(db: Db) {
  startBridgeWorker(db);
  setImmediate(() => void tick(db));
}
