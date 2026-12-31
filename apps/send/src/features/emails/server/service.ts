import type { EmailStatus } from "~/features/emails/email-status";
import type { EmailRow } from "~/features/emails/server/schema";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, lt, or, sql } from "drizzle-orm";
import {
  email,
  emailEvent,
  idempotencyKey,
} from "~/features/emails/server/schema";
import { apiKey } from "~/features/keys/server/schema";
import { env } from "~/platform/env";

const KEEP_BODY_DAYS = 30;

export type EmailFilter = {
  status?: EmailStatus;
  query?: string;
  // The id of the last e-mail of the page before.
  after?: string;
  limit?: number;
};

export async function listEmails(
  db: DbOrTx,
  workspaceId: string,
  filter: EmailFilter,
) {
  const text = filter.query?.trim().toLowerCase();
  const limit = filter.limit ?? 50;
  const rows = await db
    .select({
      id: email.id,
      from: email.fromHeader,
      to: email.to,
      subject: email.subject,
      status: email.status,
      scheduledAt: email.scheduledAt,
      createdAt: email.createdAt,
      lastError: email.lastError,
    })
    .from(email)
    .where(
      and(
        eq(email.workspaceId, workspaceId),
        filter.status ? eq(email.status, filter.status) : undefined,
        text
          ? sql`position(${text} in lower(concat_ws(' ', ${email.subject}, ${email.fromHeader}, array_to_string(${email.to} || ${email.cc} || ${email.bcc}, ' ')))) > 0`
          : undefined,
        filter.after
          ? sql`(${email.createdAt}, ${email.id}) < (select e.created_at, e.id from send.email e where e.id = ${filter.after} and e.workspace_id = ${workspaceId})`
          : undefined,
      ),
    )
    .orderBy(desc(email.createdAt), desc(email.id))
    .limit(limit + 1);
  return { emails: rows.slice(0, limit), more: rows.length > limit };
}

export type EmailListItem = Awaited<
  ReturnType<typeof listEmails>
>["emails"][number];

export async function findEmail(db: DbOrTx, workspaceId: string, id: string) {
  const [row] = await db
    .select()
    .from(email)
    .where(and(eq(email.id, id), eq(email.workspaceId, workspaceId)));
  return row ?? null;
}

/** The Message-ID header SES writes into the e-mail. */
export function messageIdOf(row: Pick<EmailRow, "sesMessageId">) {
  return row.sesMessageId
    ? `<${row.sesMessageId}@${env.SES_REGION}.amazonses.com>`
    : null;
}

export async function getEmail(db: DbOrTx, actor: Actor, id: string) {
  const row = await findEmail(db, actor.workspaceId, id);
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND", message: "No such e-mail." });
  }
  const events = await db
    .select()
    .from(emailEvent)
    .where(eq(emailEvent.emailId, row.id))
    .orderBy(asc(emailEvent.happenedAt));
  const [key] = row.keyId
    ? await db
        .select({ name: apiKey.name })
        .from(apiKey)
        .where(eq(apiKey.id, row.keyId))
    : [];
  return {
    id: row.id,
    from: row.fromHeader,
    to: row.to,
    cc: row.cc,
    bcc: row.bcc,
    replyTo: row.replyTo,
    subject: row.subject,
    text: row.text,
    html: row.html,
    tags: row.tags,
    status: row.status,
    scheduledAt: row.scheduledAt,
    createdAt: row.createdAt,
    sentAt: row.sentAt,
    lastError: row.lastError,
    nextAttemptAt: row.status === "queued" ? row.nextAttemptAt : null,
    messageId: messageIdOf(row),
    keyName: key?.name ?? null,
    events: events.map((item) => ({
      id: item.id,
      type: item.type,
      recipient: item.recipient,
      detail: item.detail,
      happenedAt: item.happenedAt,
    })),
  };
}

export type EmailView = Awaited<ReturnType<typeof getEmail>>;
export type EventView = EmailView["events"][number];

/** Deletes bodies after 30 days and old idempotency keys. The log rows stay. */
export async function dropOldContent(db: DbOrTx) {
  const ago = (ms: number) => new Date(Date.now() - ms);
  await db
    .update(email)
    .set({ text: null, html: null })
    .where(
      and(
        lt(email.nextAttemptAt, ago(KEEP_BODY_DAYS * 86_400_000)),
        or(sql`${email.text} is not null`, sql`${email.html} is not null`),
      ),
    );
  await db
    .delete(idempotencyKey)
    .where(lt(idempotencyKey.createdAt, ago(2 * 86_400_000)));
}
