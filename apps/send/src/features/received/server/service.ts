import type { AddressObject } from "mailparser";
import type { ReceivedEmailRow } from "~/features/received/server/schema";
import type { Db, DbOrTx } from "~/platform/db";
import { and, desc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { simpleParser } from "mailparser";
import { z } from "zod/v4";
import { domain } from "~/features/domains/server/schema";
import { normalizeDomain } from "~/features/emails/server/address";
import { receivedEmail } from "~/features/received/server/schema";
import { ses } from "~/features/ses/server/ses";
import { queuePayload } from "~/features/webhooks/server/queue";

const KEEP_DAYS = 30;

export const receivedNotificationSchema = z.object({
  notificationType: z.literal("Received"),
  mail: z.object({ messageId: z.string().min(1) }),
  receipt: z.object({
    recipients: z.array(z.string()).min(1),
    virusVerdict: z.object({ status: z.string() }),
    action: z.object({
      type: z.literal("S3"),
      objectKey: z.string().min(1),
    }),
  }),
});

export type ReceivedNotification = z.infer<typeof receivedNotificationSchema>;

async function workspaceOf(db: DbOrTx, address: string) {
  const name = normalizeDomain(address.slice(address.lastIndexOf("@") + 1));
  if (!name) return null;
  const labels = name.split(".");
  const [holder] = await db
    .select({ workspaceId: domain.workspaceId })
    .from(domain)
    .where(
      and(
        inArray(
          domain.name,
          labels.map((_, index) => labels.slice(index).join(".")),
        ),
        isNotNull(domain.confirmedAt),
      ),
    )
    .orderBy(desc(sql`length(${domain.name})`))
    .limit(1);
  return holder?.workspaceId ?? null;
}

function addressesOf(value: AddressObject | AddressObject[] | undefined) {
  return [value ?? []]
    .flat()
    .flatMap((object) => object.value)
    .flatMap((entry) => entry.group ?? [entry])
    .flatMap((entry) => entry.address ?? []);
}

const storable = (value: string | false | undefined) =>
  value ? value.replaceAll("\0", "") : null;

async function parse(raw: Buffer) {
  const mail = await simpleParser(raw, {
    skipHtmlToText: true,
    skipTextToHtml: true,
    skipImageLinks: true,
  });
  return {
    fromHeader: storable(mail.from?.text) ?? "",
    to: addressesOf(mail.to),
    subject: storable(mail.subject),
    text: storable(mail.text),
    html: storable(mail.html),
    messageId: storable(mail.messageId),
  };
}

export async function receiveEmail(
  db: Db,
  { mail, receipt }: ReceivedNotification,
  readRaw = ses.readReceived,
) {
  if (receipt.virusVerdict.status === "FAIL") {
    console.warn(`Dropped e-mail ${mail.messageId}: it has a virus.`);
    return "ignored";
  }
  const byWorkspace = new Map<string, string[]>();
  for (const address of receipt.recipients) {
    const workspaceId = await workspaceOf(db, address);
    if (!workspaceId) continue;
    byWorkspace.set(workspaceId, [
      ...(byWorkspace.get(workspaceId) ?? []),
      address,
    ]);
  }
  if (!byWorkspace.size) return "unknown";
  const content = await parse(await readRaw(receipt.action.objectKey));
  return db.transaction(async (tx) => {
    const rows = await tx
      .insert(receivedEmail)
      .values(
        [...byWorkspace].map(([workspaceId, receivedFor]) => ({
          ...content,
          workspaceId,
          receivedFor,
          sesMessageId: mail.messageId,
        })),
      )
      .onConflictDoNothing()
      .returning();
    for (const row of rows) {
      await queuePayload(tx, row.workspaceId, "received", {
        type: "email.received",
        created_at: row.createdAt.toISOString(),
        data: {
          email_id: row.id,
          created_at: row.createdAt.toISOString(),
          message_id: row.messageId,
          from: row.fromHeader,
          to: row.to,
          received_for: row.receivedFor,
          subject: row.subject,
        },
      });
    }
    return rows.length ? "recorded" : "repeated";
  });
}

export async function findReceived(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const [row] = await db
    .select()
    .from(receivedEmail)
    .where(
      and(eq(receivedEmail.id, id), eq(receivedEmail.workspaceId, workspaceId)),
    );
  return row ?? null;
}

export async function readAttachments(
  row: ReceivedEmailRow,
  readRaw = ses.readReceived,
) {
  const mail = await simpleParser(await readRaw(row.sesMessageId), {
    skipHtmlToText: true,
    skipTextToHtml: true,
    skipImageLinks: true,
  });
  return mail.attachments.map((file) => ({
    filename: storable(file.filename),
    contentType: file.contentType,
    size: file.size,
    inline: file.related === true || file.contentDisposition === "inline",
    content: file.content,
  }));
}

export async function dropOldReceived(db: DbOrTx) {
  await db
    .delete(receivedEmail)
    .where(
      lt(
        receivedEmail.createdAt,
        new Date(Date.now() - KEEP_DAYS * 86_400_000),
      ),
    );
}
