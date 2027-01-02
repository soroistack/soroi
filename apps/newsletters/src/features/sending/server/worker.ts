import type {
  NewsletterRow,
  RecipientRow,
} from "~/features/newsletters/server/schema";
import type { SenderRow } from "~/features/settings/server/schema";
import type { Db } from "~/platform/db";
import { and, eq, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { block } from "~/features/blocks/server/schema";
import { mailable } from "~/features/contacts/server/audience";
import { newsletterMail } from "~/features/newsletters/server/mail";
import { newsletter, recipient } from "~/features/newsletters/server/schema";
import { cancelMail, KEY_HOURS } from "~/features/sending/server/stop-mail";
import { findSender, sendClientOf } from "~/features/settings/server/service";

const BATCH = 20;
const CHUNK = 5_000;
const RETRY_SECONDS = 10;

async function startDue(db: Db) {
  const due = await db
    .select({ id: newsletter.id })
    .from(newsletter)
    .where(
      and(
        eq(newsletter.status, "scheduled"),
        lte(newsletter.scheduledAt, sql`now()`),
      ),
    );
  for (const { id } of due) {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(newsletter)
        .set({ status: "sending", startedAt: sql`now()`, note: "" })
        .where(and(eq(newsletter.id, id), eq(newsletter.status, "scheduled")))
        .returning();
      if (!row) return;
      await tx.execute(sql`lock table ${block} in share mode`);
      const people = await mailable(tx, row.workspaceId, row.tags);
      for (let at = 0; at < people.length; at += CHUNK) {
        await tx.insert(recipient).values(
          people.slice(at, at + CHUNK).map(({ address }) => ({
            newsletterId: row.id,
            workspaceId: row.workspaceId,
            address,
          })),
        );
      }
    });
  }
}

async function retryCancels(db: Db) {
  const rows = await db
    .select({ id: recipient.id })
    .from(recipient)
    .where(
      and(
        eq(recipient.status, "canceling"),
        or(isNull(recipient.leaseUntil), lt(recipient.leaseUntil, sql`now()`)),
      ),
    )
    .limit(BATCH);
  await cancelMail(
    db,
    rows.map((row) => row.id),
  );
}

async function claim(db: Db) {
  await db
    .update(recipient)
    .set({
      status: "failed",
      reason: "Nobody knows if it went out, so it was not sent again",
    })
    .where(
      and(
        eq(recipient.status, "posting"),
        lt(recipient.leaseUntil, sql`now()`),
        lt(recipient.postedAt, sql`now() - ${`${KEY_HOURS} hours`}::interval`),
      ),
    );
  const running = db
    .select({ id: newsletter.id })
    .from(newsletter)
    .where(
      and(
        eq(newsletter.status, "sending"),
        or(isNull(newsletter.holdUntil), lte(newsletter.holdUntil, sql`now()`)),
      ),
    );
  const next = db
    .select({ id: recipient.id })
    .from(recipient)
    .where(
      and(
        inArray(recipient.newsletterId, running),
        or(
          eq(recipient.status, "waiting"),
          and(
            eq(recipient.status, "posting"),
            lt(recipient.leaseUntil, sql`now()`),
          ),
        ),
      ),
    )
    .orderBy(recipient.id)
    .limit(BATCH)
    .for("update", { skipLocked: true });
  return db
    .update(recipient)
    .set({
      status: "posting",
      tries: sql`${recipient.tries} + 1`,
      postedAt: sql`coalesce(${recipient.postedAt}, now())`,
      leaseUntil: sql`now() + interval '1 minute'`,
    })
    .where(inArray(recipient.id, next))
    .returning();
}

const stillPosting = (row: RecipientRow) =>
  and(eq(recipient.id, row.id), eq(recipient.status, "posting"));

async function holdWorkspace(
  db: Db,
  workspaceId: string,
  seconds: number,
  note: string,
) {
  await db
    .update(newsletter)
    .set({
      holdUntil: sql`now() + ${`${seconds} seconds`}::interval`,
      note,
    })
    .where(
      and(
        eq(newsletter.workspaceId, workspaceId),
        eq(newsletter.status, "sending"),
      ),
    );
}

async function pauseWorkspace(db: Db, workspaceId: string, note: string) {
  await db
    .update(newsletter)
    .set({ status: "paused", holdUntil: null, note })
    .where(
      and(
        eq(newsletter.workspaceId, workspaceId),
        eq(newsletter.status, "sending"),
      ),
    );
}

async function postOne(
  db: Db,
  row: RecipientRow,
  mailing: NewsletterRow,
  from: SenderRow | null,
) {
  const askAgain = () =>
    db
      .update(recipient)
      .set({
        leaseUntil: sql`now() + ${`${RETRY_SECONDS} seconds`}::interval`,
      })
      .where(stillPosting(row));
  const notTaken = () =>
    row.tries > 1
      ? askAgain()
      : db
          .update(recipient)
          .set({
            status: "waiting",
            tries: 0,
            postedAt: null,
            leaseUntil: null,
          })
          .where(stillPosting(row));

  const client = sendClientOf(from);
  if (!client || !from) {
    await notTaken();
    return pauseWorkspace(db, row.workspaceId, "Soroi Send is not connected.");
  }
  const outcome = await client.post(
    newsletterMail(mailing, from, row.address, row.id),
    row.id,
  );
  switch (outcome.kind) {
    case "accepted":
      await db
        .update(recipient)
        .set({ status: "accepted", leaseUntil: null })
        .where(stillPosting(row));
      return;
    case "bad-mail":
      await db
        .update(recipient)
        .set({ status: "failed", reason: outcome.message })
        .where(stillPosting(row));
      return;
    case "wait":
      await notTaken();
      return holdWorkspace(
        db,
        row.workspaceId,
        outcome.seconds,
        outcome.message,
      );
    case "refused":
      await notTaken();
      return pauseWorkspace(db, row.workspaceId, outcome.message);
    case "unknown":
      await askAgain();
      return holdWorkspace(
        db,
        row.workspaceId,
        RETRY_SECONDS,
        "Soroi Send does not answer. Trying again.",
      );
  }
}

async function finishDone(db: Db) {
  await db
    .update(newsletter)
    .set({ status: "sent", finishedAt: sql`now()`, holdUntil: null, note: "" })
    .where(
      and(
        eq(newsletter.status, "sending"),
        sql`not exists (select 1 from ${recipient} r where r.newsletter_id = ${newsletter.id} and r.status in ('waiting', 'posting'))`,
      ),
    );
}

export async function runSending(db: Db) {
  let count = 0;
  do {
    await startDue(db);
    await retryCancels(db);
    const rows = await claim(db);
    count = rows.length;
    if (count) {
      const mailings = await db
        .select()
        .from(newsletter)
        .where(
          inArray(
            newsletter.id,
            rows.map((row) => row.newsletterId),
          ),
        );
      const senders = new Map<string, SenderRow | null>();
      for (const { workspaceId } of mailings) {
        if (!senders.has(workspaceId))
          senders.set(workspaceId, await findSender(db, workspaceId));
      }
      await Promise.all(
        rows.map((row) =>
          postOne(
            db,
            row,
            mailings.find((item) => item.id === row.newsletterId)!,
            senders.get(row.workspaceId) ?? null,
          ).catch((error: unknown) =>
            console.error(`Mail ${row.id} failed`, error),
          ),
        ),
      );
    }
    await finishDone(db);
  } while (count);
}
