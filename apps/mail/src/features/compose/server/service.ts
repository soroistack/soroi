import { randomUUID } from "node:crypto";
import type { SQL } from "drizzle-orm";
import type {
  ComposeMode,
  DraftContent,
} from "~/features/compose/server/quote";
import type { Draft } from "~/features/compose/server/schema";
import type { Address } from "~/features/inbound/server/parse-mail";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNull,
  lt,
  or,
} from "drizzle-orm";
import parseAddresses from "nodemailer/lib/addressparser";
import MailComposer from "nodemailer/lib/mail-composer";
import { draftFrom, EMPTY_DRAFT } from "~/features/compose/server/quote";
import { draft, draftFile } from "~/features/compose/server/schema";
import { sendThroughGmail } from "~/features/google/server/gmail";
import {
  messageFiles,
  parseMessage,
} from "~/features/inbound/server/parse-mail";
import { publish } from "~/features/live/server/live-bus";
import { mailbox } from "~/features/mailbox/server/schema";
import {
  googleOf,
  ownAddresses,
  quotaBytes,
  usedBytes,
} from "~/features/mailbox/server/service";
import {
  blobStore,
  getSealed,
  putSealed,
} from "~/features/storage/server/blob-store";
import { fileMessage, rawKey } from "~/features/threads/server/file-message";
import { thread } from "~/features/threads/server/schema";
import {
  openFiles,
  openMessageHead,
  requireMessage,
} from "~/features/threads/server/service";
import { env } from "~/platform/env";
import { open, openAs, seal } from "~/platform/sealed";

export const MAX_FILES_BYTES = 25 * 1024 * 1024;
const SENDING_TIMEOUT = 2 * 60 * 1000;

export interface DraftFileView {
  id: string;
  name: string;
  type: string;
  size: number;
}

export interface DraftView {
  id: string;
  box: number;
  from: number;
  content: DraftContent;
  replyToId: string | null;
  files: DraftFileView[];
  updatedAt: Date;
}

const fileKey = (box: Mailbox, id: string) => `${box.id}/draft/${id}`;

const noSuchDraft = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "This draft does not exist.",
  });

async function requireDraft(db: DbOrTx, box: Mailbox, id: string) {
  const [row] = await db
    .select()
    .from(draft)
    .where(and(eq(draft.mailboxId, box.id), eq(draft.id, id)));
  if (!row) throw noSuchDraft();
  return row;
}

async function filesOf(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(draftFile)
    .where(inArray(draftFile.draftId, ids))
    .orderBy(asc(draftFile.createdAt), asc(draftFile.id));
  return rows.map((row) => ({
    draftId: row.draftId,
    id: row.id,
    size: row.size,
    ...openAs<{ name: string; type: string }>(
      "mail.draft_file.head",
      row.id,
      row.head,
    ),
  }));
}

async function draftViews(
  db: DbOrTx,
  boxes: Mailbox[],
  which?: SQL,
): Promise<DraftView[]> {
  const rows = await db
    .select({ ...getTableColumns(draft), from: mailbox.number })
    .from(draft)
    .leftJoin(mailbox, eq(mailbox.id, draft.senderId))
    .where(
      and(
        inArray(
          draft.mailboxId,
          boxes.map((box) => box.id),
        ),
        which,
      ),
    )
    .orderBy(desc(draft.updatedAt))
    .limit(200);
  const files = await filesOf(
    db,
    rows.map((row) => row.id),
  );
  const numbers = new Map(boxes.map((box) => [box.id, box.number]));
  return rows.map((row) => ({
    id: row.id,
    box: numbers.get(row.mailboxId)!,
    from: row.from ?? numbers.get(row.mailboxId)!,
    content: openAs<DraftContent>("mail.draft.content", row.id, row.content),
    replyToId: row.replyToId,
    files: files
      .filter((file) => file.draftId === row.id)
      .map(({ draftId: _draftId, ...file }) => file),
    updatedAt: row.updatedAt,
  }));
}

export const listDrafts = (db: DbOrTx, boxes: Mailbox[]) =>
  draftViews(db, boxes);

export async function getDraft(db: DbOrTx, boxes: Mailbox[], id: string) {
  const [found] = await draftViews(db, boxes, eq(draft.id, id));
  if (!found) throw noSuchDraft();
  return found;
}

export async function createDraft(
  db: Db,
  box: Mailbox,
  input: {
    mode?: ComposeMode;
    messageId?: string;
    content?: Partial<DraftContent>;
    timeZone?: string;
  },
) {
  const id = randomUUID();
  let content: DraftContent = EMPTY_DRAFT;
  let replyToId: string | null = null;
  let attachments: { name: string; type: string; bytes: Buffer }[] = [];
  if (input.mode && input.messageId) {
    const original = await requireMessage(db, box, input.messageId);
    content = draftFrom(
      input.mode,
      {
        head: openMessageHead(original),
        text: open("mail.message.text", original.id, original.text),
        at: original.at,
        outgoing: original.outgoing,
      },
      ownAddresses(box),
      input.timeZone ?? "UTC",
    );
    if (input.mode === "forward") {
      const files = openFiles(original);
      const raw = files.length > 0 ? await getSealed(rawKey(original)) : null;
      const contents = raw ? await messageFiles(raw) : [];
      attachments = files.flatMap((file, index) =>
        file.inline || !contents[index]
          ? []
          : [{ name: file.name, type: file.type, bytes: contents[index] }],
      );
    } else replyToId = original.id;
  }
  if (input.content) {
    const { text, ...rest } = input.content;
    content = {
      ...content,
      ...rest,
      text: text === undefined ? content.text : `${text}${content.text}`,
    };
  }
  await db.insert(draft).values({
    id,
    mailboxId: box.id,
    content: seal("mail.draft.content", id, content),
    replyToId,
  });
  for (const file of attachments) await addDraftFile(db, box, id, file);
  publish(box);
  return id;
}

export async function saveDraft(
  db: Db,
  box: Mailbox,
  id: string,
  content: DraftContent,
  sender?: Mailbox,
) {
  await requireDraft(db, box, id);
  await db
    .update(draft)
    .set({
      senderId: sender?.id,
      content: seal("mail.draft.content", id, content),
      updatedAt: new Date(),
    })
    .where(eq(draft.id, id));
}

export async function deleteDraft(db: Db, box: Mailbox, id: string) {
  await requireDraft(db, box, id);
  const files = await filesOf(db, [id]);
  await db.delete(draft).where(eq(draft.id, id));
  for (const file of files) await blobStore().remove(fileKey(box, file.id));
  publish(box);
}

export async function addDraftFile(
  db: Db,
  box: Mailbox,
  draftId: string,
  file: { name: string; type: string; bytes: Buffer },
): Promise<DraftFileView> {
  await requireDraft(db, box, draftId);
  const before = (await filesOf(db, [draftId])).reduce(
    (sum, item) => sum + item.size,
    0,
  );
  if (before + file.bytes.length > MAX_FILES_BYTES)
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: "Gmail takes at most 25 MB of attachments in one mail.",
    });
  if ((await usedBytes(db, box)) + file.bytes.length > quotaBytes())
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: "This file does not fit into your mailbox.",
    });
  const id = randomUUID();
  await putSealed(fileKey(box, id), file.bytes);
  const { name, type } = file;
  await db.insert(draftFile).values({
    id,
    draftId,
    head: seal("mail.draft_file.head", id, { name, type }),
    size: file.bytes.length,
  });
  return { id, name, type, size: file.bytes.length };
}

export async function removeDraftFile(
  db: Db,
  box: Mailbox,
  draftId: string,
  id: string,
) {
  await requireDraft(db, box, draftId);
  await db
    .delete(draftFile)
    .where(and(eq(draftFile.id, id), eq(draftFile.draftId, draftId)));
  await blobStore().remove(fileKey(box, id));
}

function readAddresses(field: string, text: string): Address[] {
  const found = parseAddresses(text, { flatten: true });
  for (const { address, name } of found) {
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(address))
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `"${address || name}" in ${field} is not an e-mail address.`,
      });
  }
  return found.map(({ name, address }) => ({ name, address }));
}

const bracketed = (id: string) => `<${id}>`;

async function buildMessage(
  db: Db,
  box: Mailbox,
  from: Address,
  content: DraftContent,
  row: Draft,
) {
  const to = readAddresses("To", content.to);
  const cc = readAddresses("Cc", content.cc);
  const bcc = readAddresses("Bcc", content.bcc);
  if (to.length + cc.length + bcc.length === 0)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Say who gets the mail.",
    });
  const original = row.replyToId
    ? await requireMessage(db, box, row.replyToId)
    : null;
  const head = original && openMessageHead(original);
  const attachments = [];
  for (const file of await filesOf(db, [row.id])) {
    const bytes = await getSealed(fileKey(box, file.id));
    if (!bytes)
      throw new TRPCError({
        code: "NOT_FOUND",
        message: `${file.name} is gone. Remove it and attach it again.`,
      });
    attachments.push({
      filename: file.name,
      contentType: file.type,
      content: bytes,
    });
  }
  const composed = new MailComposer({
    from,
    to,
    cc,
    bcc,
    subject: content.subject,
    text: content.text,
    messageId: `<${randomUUID()}@${new URL(env.BASE_URL).hostname}>`,
    inReplyTo: head?.messageId ? bracketed(head.messageId) : undefined,
    references: head
      ? [...head.references, ...(head.messageId ? [head.messageId] : [])]
          .slice(-20)
          .map(bracketed)
      : undefined,
    attachments,
    disableFileAccess: true,
    disableUrlAccess: true,
  }).compile();
  composed.keepBcc = true;
  return { raw: await composed.build(), original };
}

async function senderOf(db: Db, box: Mailbox, row: Draft) {
  if (!row.senderId) return box;
  const [sender] = await db
    .select()
    .from(mailbox)
    .where(and(eq(mailbox.id, row.senderId), eq(mailbox.userId, box.userId)));
  return sender ?? box;
}

export async function sendDraft(db: Db, box: Mailbox, id: string) {
  const row = await requireDraft(db, box, id);
  const sender = await senderOf(db, box, row);
  const account = googleOf(sender);
  if (!account)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Connect Gmail in Settings first. Mail is sent through it.",
    });
  const content = openAs<DraftContent>("mail.draft.content", id, row.content);
  const { raw, original } = await buildMessage(
    db,
    box,
    { name: account.name ?? "", address: account.email },
    content,
    row,
  );
  const [locked] = await db
    .update(draft)
    .set({ sendingAt: new Date() })
    .where(
      and(
        eq(draft.id, id),
        or(
          isNull(draft.sendingAt),
          lt(draft.sendingAt, new Date(Date.now() - SENDING_TIMEOUT)),
        ),
      ),
    )
    .returning({ id: draft.id });
  if (!locked)
    throw new TRPCError({
      code: "CONFLICT",
      message: "This mail is already on its way.",
    });
  let sent: { id: string; threadId: string };
  try {
    const [parent] =
      original && sender.id === box.id
        ? await db.select().from(thread).where(eq(thread.id, original.threadId))
        : [];
    sent = await sendThroughGmail(sender, raw, parent?.gmailThreadId ?? null);
  } catch (error) {
    await db.update(draft).set({ sendingAt: null }).where(eq(draft.id, id));
    throw error;
  }
  let threadId: string | null = null;
  try {
    const parsed = await parseMessage(raw);
    const home = original ? box : sender;
    const ofHome = home.id === sender.id;
    const filed = await fileMessage(
      db,
      home,
      { ...parsed, gmailThreadId: ofHome ? sent.threadId : null },
      raw,
      {
        at: new Date(),
        outgoing: true,
        unread: false,
        place: "archive",
        gmailId: ofHome ? sent.id : undefined,
        threadId: original?.threadId,
      },
    );
    threadId = filed.threadId;
  } catch (error) {
    console.error("A sent message could not be stored", error);
  }
  await deleteDraft(db, box, id);
  return { threadId };
}
