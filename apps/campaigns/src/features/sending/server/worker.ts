import type {
  CampaignRow,
  RecipientRow,
} from "~/features/campaigns/server/schema";
import type { SenderRow } from "~/features/settings/server/schema";
import type { Db } from "~/platform/db";
import { and, eq, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { block } from "~/features/blocks/server/schema";
import { campaignMail } from "~/features/campaigns/server/mail";
import { campaign, recipient } from "~/features/campaigns/server/schema";
import { mailable } from "~/features/contacts/server/audience";
import { cancelMail, KEY_HOURS } from "~/features/sending/server/stop-mail";
import { findSender, sendClientOf } from "~/features/settings/server/service";

const BATCH = 20;
const CHUNK = 5_000;
const RETRY_SECONDS = 10;

/**
 * Starts the campaigns whose time has come: writes down everybody they go to, in one step.
 * A person who unsubscribes afterwards is found in this list, see stopMail.
 */
async function startDue(db: Db) {
  const due = await db
    .select({ id: campaign.id })
    .from(campaign)
    .where(
      and(
        eq(campaign.status, "scheduled"),
        lte(campaign.scheduledAt, sql`now()`),
      ),
    );
  for (const { id } of due) {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(campaign)
        .set({ status: "sending", startedAt: sql`now()`, note: "" })
        .where(and(eq(campaign.id, id), eq(campaign.status, "scheduled")))
        .returning();
      if (!row) return;
      // Nobody can unsubscribe between reading the contacts and saving the list.
      await tx.execute(sql`lock table ${block} in share mode`);
      const people = await mailable(tx, row.workspaceId, row.tags);
      for (let at = 0; at < people.length; at += CHUNK) {
        await tx.insert(recipient).values(
          people.slice(at, at + CHUNK).map(({ address }) => ({
            campaignId: row.id,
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

/**
 * Takes people out of the line for one minute. A row that is still "posting" after that was cut
 * off by a restart: nobody knows if Soroi Send got it, so it is posted again with the same
 * idempotency key, and Send answers with the mail it has.
 */
async function claim(db: Db) {
  // After a day Send has forgotten the key, and a second call could be a second mail.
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
    .select({ id: campaign.id })
    .from(campaign)
    .where(
      and(
        eq(campaign.status, "sending"),
        or(isNull(campaign.holdUntil), lte(campaign.holdUntil, sql`now()`)),
      ),
    );
  const next = db
    .select({ id: recipient.id })
    .from(recipient)
    .where(
      and(
        inArray(recipient.campaignId, running),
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

// Every write below holds only while the row is still "posting". A person who left in the
// meantime is "canceling", and stays that.
const stillPosting = (row: RecipientRow) =>
  and(eq(recipient.id, row.id), eq(recipient.status, "posting"));

async function holdWorkspace(
  db: Db,
  workspaceId: string,
  seconds: number,
  note: string,
) {
  await db
    .update(campaign)
    .set({
      holdUntil: sql`now() + ${`${seconds} seconds`}::interval`,
      note,
    })
    .where(
      and(
        eq(campaign.workspaceId, workspaceId),
        eq(campaign.status, "sending"),
      ),
    );
}

async function pauseWorkspace(db: Db, workspaceId: string, note: string) {
  await db
    .update(campaign)
    .set({ status: "paused", holdUntil: null, note })
    .where(
      and(
        eq(campaign.workspaceId, workspaceId),
        eq(campaign.status, "sending"),
      ),
    );
}

async function postOne(
  db: Db,
  row: RecipientRow,
  mailing: CampaignRow,
  from: SenderRow | null,
) {
  // Send may have the mail. The row stays "posting" and keeps its age, see KEY_HOURS.
  const askAgain = () =>
    db
      .update(recipient)
      .set({
        leaseUntil: sql`now() + ${`${RETRY_SECONDS} seconds`}::interval`,
      })
      .where(stillPosting(row));
  // Send took nothing now. Only when this was the first call is it sure that Send has nothing.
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
    campaignMail(mailing, from, row.address, row.id),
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
    .update(campaign)
    .set({ status: "sent", finishedAt: sql`now()`, holdUntil: null, note: "" })
    .where(
      and(
        eq(campaign.status, "sending"),
        sql`not exists (select 1 from ${recipient} r where r.campaign_id = ${campaign.id} and r.status in ('waiting', 'posting'))`,
      ),
    );
}

/** One round of the worker. Everything it needs to go on is in the database, so it can die anywhere. */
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
        .from(campaign)
        .where(
          inArray(
            campaign.id,
            rows.map((row) => row.campaignId),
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
            mailings.find((item) => item.id === row.campaignId)!,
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
