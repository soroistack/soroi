import { randomUUID } from "node:crypto";
import type { EmailInput } from "~/features/emails/server/email-input";
import type { Db, DbOrTx } from "~/platform/db";
import { and, eq, inArray, lt, ne } from "drizzle-orm";
import { apiError } from "~/features/api/server/api-error";
import { isConfirmedDomain } from "~/features/domains/server/service";
import { parseMailbox, recipientsOf } from "~/features/emails/server/address";
import { cancelQueued } from "~/features/emails/server/cancel";
import { htmlToText } from "~/features/emails/server/html-text";
import {
  email,
  emailAttachment,
  idempotencyKey,
} from "~/features/emails/server/schema";
import { mayUseSend } from "~/features/limits/server/allowed-workspaces";
import { isPaused } from "~/features/limits/server/pause";
import { takeQuota } from "~/features/limits/server/quota";

const IDEMPOTENCY_HOURS = 24;

type Caller = { workspaceId: string; keyId: string | null };

// Two calls with the same key wait for each other here, so only one of them sends.
async function claimKey(
  tx: DbOrTx,
  workspaceId: string,
  repeat: { key: string; bodyHash: string },
  emailIds: string[],
) {
  const same = and(
    eq(idempotencyKey.workspaceId, workspaceId),
    eq(idempotencyKey.key, repeat.key),
  );
  await tx
    .delete(idempotencyKey)
    .where(
      and(
        same,
        lt(
          idempotencyKey.createdAt,
          new Date(Date.now() - IDEMPOTENCY_HOURS * 3_600_000),
        ),
      ),
    );
  const [claimed] = await tx
    .insert(idempotencyKey)
    .values({ workspaceId, ...repeat, emailIds })
    .onConflictDoNothing()
    .returning();
  if (claimed) return null;
  const [earlier] = await tx.select().from(idempotencyKey).where(same);
  if (earlier?.bodyHash !== repeat.bodyHash) {
    throw apiError(
      409,
      "invalid_idempotent_request",
      "This idempotency key was used with another body in the last 24 hours.",
    );
  }
  return earlier.emailIds;
}

/**
 * Stops the e-mails of an idempotency key that still wait. A call with the key that comes later
 * sends nothing, so the caller can cancel a send whose answer it never got. `canceled` is false
 * when an e-mail is on its way already.
 */
export async function cancelByKey(db: Db, workspaceId: string, key: string) {
  return db.transaction(async (tx) => {
    // Waits for a running call with the same key.
    const [unused] = await tx
      .insert(idempotencyKey)
      .values({ workspaceId, key, bodyHash: "canceled", emailIds: [] })
      .onConflictDoNothing()
      .returning();
    if (unused) return { canceled: true };
    const [used] = await tx
      .select()
      .from(idempotencyKey)
      .where(
        and(
          eq(idempotencyKey.workspaceId, workspaceId),
          eq(idempotencyKey.key, key),
        ),
      );
    const ids = used?.emailIds ?? [];
    for (const emailId of ids) await cancelQueued(tx, { emailId, workspaceId });
    const gone = await tx
      .select({ id: email.id })
      .from(email)
      .where(and(inArray(email.id, ids), ne(email.status, "canceled")));
    return { canceled: gone.length === 0 };
  });
}

/**
 * Checks and queues e-mails. All of them are taken or none. The sending worker picks them up
 * within a second. Returns their ids in the same order.
 */
export async function acceptEmails(
  db: Db,
  caller: Caller,
  inputs: EmailInput[],
  repeat?: { key: string; bodyHash: string },
) {
  const { workspaceId, keyId } = caller;
  return db.transaction(async (tx) => {
    const ids = inputs.map(() => randomUUID());
    if (repeat) {
      const earlier = await claimKey(tx, workspaceId, repeat, ids);
      if (earlier) return earlier;
    }
    if (!mayUseSend(workspaceId)) {
      throw apiError(
        403,
        "invalid_permission",
        "Sending is not open for this workspace yet.",
      );
    }
    if (await isPaused(tx, workspaceId)) {
      throw apiError(
        403,
        "sending_paused",
        "Sending is paused because too many e-mails bounced or were reported. An admin can resume it in Soroi Send.",
      );
    }
    const domainOf = (input: EmailInput) =>
      parseMailbox(input.from)!.address.split("@")[1]!;
    for (const name of new Set(inputs.map(domainOf))) {
      if (!(await isConfirmedDomain(tx, workspaceId, name))) {
        throw apiError(
          403,
          "validation_error",
          `The ${name} domain is not confirmed in this workspace. Add it in Soroi Send and set its DNS records.`,
        );
      }
    }
    await takeQuota(
      tx,
      caller,
      inputs.reduce((sum, input) => sum + recipientsOf(input).length, 0),
    );
    const now = new Date();
    await tx.insert(email).values(
      inputs.map((input, index) => ({
        id: ids[index]!,
        workspaceId,
        keyId,
        fromHeader: input.from,
        fromDomain: domainOf(input),
        to: input.to,
        cc: input.cc,
        bcc: input.bcc,
        replyTo: input.reply_to,
        subject: input.subject,
        // An empty text is the caller's wish for an HTML-only e-mail, as in Resend.
        text: input.text ?? (input.html ? htmlToText(input.html) : null),
        html: input.html ?? null,
        headers: input.headers ?? {},
        tags: input.tags ?? [],
        sendOnce: input.send_once ?? false,
        scheduledAt: input.scheduled_at ?? null,
        nextAttemptAt: input.scheduled_at ?? now,
      })),
    );
    const files = inputs.flatMap((input, index) =>
      (input.attachments ?? []).map((file) => ({
        ...file,
        emailId: ids[index]!,
      })),
    );
    if (files.length) await tx.insert(emailAttachment).values(files);
    return ids;
  });
}
