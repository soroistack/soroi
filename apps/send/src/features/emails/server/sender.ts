import type { EmailRow } from "~/features/emails/server/schema";
import type { Db } from "~/platform/db";
import { and, eq, inArray, lte, not, sql } from "drizzle-orm";
import { isConfirmedDomain } from "~/features/domains/server/service";
import {
  addressKey,
  parseMailbox,
  recipientsOf,
} from "~/features/emails/server/address";
import { recordEvent } from "~/features/emails/server/events";
import { buildMime } from "~/features/emails/server/mime";
import { email, emailAttachment } from "~/features/emails/server/schema";
import { isRevoked } from "~/features/keys/server/service";
import { mayUseSend } from "~/features/limits/server/allowed-workspaces";
import { isPaused } from "~/features/limits/server/pause";
import { workspaceExists } from "~/features/members/server/members";
import { ses } from "~/features/ses/server/ses";
import { canRetry, surelyNotSent } from "~/features/ses/server/ses-error";
import { suppressedAmong } from "~/features/suppressions/server/service";
import { env } from "~/platform/env";

// The wait after each failed try. After the last one the e-mail fails: 7 tries in about 9 hours.
const RETRY_DELAYS_MS = [
  10_000,
  60_000,
  5 * 60_000,
  30 * 60_000,
  2 * 3_600_000,
  6 * 3_600_000,
];

const cutOff = and(eq(email.status, "sending"), eq(email.sendOnce, true));

async function failCutOff(db: Db) {
  const rows = await db
    .select()
    .from(email)
    .where(and(cutOff, lte(email.nextAttemptAt, sql`now()`)))
    .limit(100);
  for (const row of rows) {
    await fail(
      db,
      row,
      "The server stopped while this e-mail went out. It is not sent again, because it may have arrived.",
    );
  }
}

// Takes due e-mails and hides them for 10 minutes. An e-mail that is still "sending" after that
// was cut off by a restart and goes again: twice is better than never for a password reset.
async function claimDue(db: Db) {
  const due = db
    .select({ id: email.id })
    .from(email)
    .where(
      and(
        inArray(email.status, ["queued", "sending"]),
        not(cutOff!),
        lte(email.nextAttemptAt, sql`now()`),
      ),
    )
    .orderBy(email.nextAttemptAt)
    .limit(env.SES_MAX_PER_SECOND)
    .for("update", { skipLocked: true });
  return db
    .update(email)
    .set({
      status: "sending",
      attempts: sql`${email.attempts} + 1`,
      nextAttemptAt: sql`now() + interval '10 minutes'`,
    })
    .where(inArray(email.id, due))
    .returning();
}

async function fail(db: Db, row: EmailRow, message: string) {
  await db.transaction(async (tx) => {
    await recordEvent(tx, row.id, {
      type: "failed",
      recipient: "",
      detail: { message },
      at: new Date(),
    });
    await tx
      .update(email)
      .set({ lastError: message })
      .where(eq(email.id, row.id));
    await tx.delete(emailAttachment).where(eq(emailAttachment.emailId, row.id));
  });
}

// The last check before SES. It covers what changed while the e-mail waited in the queue.
async function refusal(db: Db, row: EmailRow) {
  if (!mayUseSend(row.workspaceId))
    return "Sending is not open for this workspace.";
  if (!(await workspaceExists(db, row.workspaceId)))
    return "The workspace was deleted.";
  if (!(await isConfirmedDomain(db, row.workspaceId, row.fromDomain)))
    return `${row.fromDomain} is not a confirmed domain of this workspace.`;
  if (await isPaused(db, row.workspaceId, row.fromDomain))
    return `Sending from ${row.fromDomain} is paused.`;
  if (row.keyId && (await isRevoked(db, row.keyId)))
    return "The API key was revoked.";
  return null;
}

/** Takes out the addresses that bounced, complained or were blocked. Returns the rest. */
async function withoutSuppressed(db: Db, row: EmailRow) {
  const all = recipientsOf(row);
  const blocked = await suppressedAmong(db, row.workspaceId, all);
  if (!blocked.size) return all;
  const allowed = all.filter((address) => !blocked.has(addressKey(address)));
  await db.transaction(async (tx) => {
    for (const [recipient, reason] of blocked) {
      await recordEvent(tx, row.id, {
        type: "suppressed",
        recipient,
        detail: { reason },
        at: new Date(),
      });
    }
    if (allowed.length) return;
    await tx
      .update(email)
      .set({ status: "suppressed" })
      .where(eq(email.id, row.id));
    await tx.delete(emailAttachment).where(eq(emailAttachment.emailId, row.id));
  });
  return allowed;
}

async function sendOne(db: Db, row: EmailRow) {
  const refused = await refusal(db, row);
  if (refused) return fail(db, row, refused);
  const recipients = await withoutSuppressed(db, row);
  if (!recipients.length) return;
  const attachments = await db
    .select()
    .from(emailAttachment)
    .where(eq(emailAttachment.emailId, row.id));
  let sesMessageId: string;
  try {
    sesMessageId = await ses.send({
      emailId: row.id,
      from: parseMailbox(row.fromHeader)!.address,
      recipients,
      raw: await buildMime(row, attachments),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const delay = RETRY_DELAYS_MS[row.attempts - 1];
    const again = row.sendOnce ? surelyNotSent(error) : canRetry(error);
    if (!again || delay === undefined) return fail(db, row, message);
    await db
      .update(email)
      .set({
        status: "queued",
        lastError: message,
        nextAttemptAt: new Date(Date.now() + delay),
      })
      .where(eq(email.id, row.id));
    return;
  }
  await db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .update(email)
      .set({ sesMessageId, sentAt: now, lastError: null })
      .where(eq(email.id, row.id));
    await tx.delete(emailAttachment).where(eq(emailAttachment.emailId, row.id));
    await recordEvent(tx, row.id, {
      type: "sent",
      recipient: "",
      detail: {},
      at: now,
    });
  });
}

/** Sends every due e-mail, at most SES_MAX_PER_SECOND in a second. */
export async function sendDueEmails(db: Db) {
  await failCutOff(db);
  let total = 0;
  for (;;) {
    const started = Date.now();
    const rows = await claimDue(db);
    await Promise.all(
      rows.map((row) =>
        sendOne(db, row).catch((error: unknown) =>
          console.error(`E-mail ${row.id} failed`, error),
        ),
      ),
    );
    total += rows.length;
    if (rows.length < env.SES_MAX_PER_SECOND) return total;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.max(0, 1_000 - (Date.now() - started))),
    );
  }
}
