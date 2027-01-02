import type {
  Address,
  MessageFile,
  MessageHead,
} from "~/features/inbound/server/parse-mail";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { Message, Place, Thread } from "~/features/threads/server/schema";
import type { Db, DbOrTx } from "~/platform/db";
import { SealError } from "@soroi/encryption";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  notInArray,
  sql,
} from "drizzle-orm";
import { draft } from "~/features/compose/server/schema";
import { publish } from "~/features/live/server/live-bus";
import { lookupHasher } from "~/features/mailbox/server/service";
import { blobStore } from "~/features/storage/server/blob-store";
import { HIDDEN_PLACES } from "~/features/threads/places";
import {
  ensureLabel,
  openHead,
  rawKey,
} from "~/features/threads/server/file-message";
import {
  label,
  message,
  thread,
  threadLabel,
} from "~/features/threads/server/schema";
import { blockSenders, unblockSenders } from "~/features/threads/server/spam";
import { open, openAs, seal } from "~/platform/sealed";

export type Folder = Place | "sent";

export interface LabelView {
  id: string;
  box: number;
  name: string;
}

export interface ThreadView {
  id: string;
  box: number;
  subject: string;
  preview: string;
  people: (Address & { me: boolean })[];
  sentTo: Address[];
  place: Place;
  unread: number;
  messages: number;
  hasFiles: boolean;
  at: Date;
  labels: LabelView[];
  hasDraft: boolean;
}

export interface FileView {
  index: number;
  name: string;
  type: string;
  size: number;
}

export interface MessageView {
  id: string;
  head: MessageHead;
  text: string;
  hasHtml: boolean;
  files: FileView[];
  outgoing: boolean;
  unread: boolean;
  senderCheck: Message["senderCheck"];
  at: Date;
}

export interface ThreadCursor {
  at: Date;
  id: string;
}

const PAGE = 50;
const idsOf = (boxes: Mailbox[]) => boxes.map((box) => box.id);
const numberOf = (boxes: Mailbox[], mailboxId: string) =>
  boxes.find((box) => box.id === mailboxId)!.number;
const notFound = (what: string) =>
  new TRPCError({ code: "NOT_FOUND", message: `This ${what} does not exist.` });

export async function listLabels(
  db: DbOrTx,
  boxes: Mailbox[],
): Promise<LabelView[]> {
  const rows = await db
    .select()
    .from(label)
    .where(inArray(label.mailboxId, idsOf(boxes)));
  return rows
    .map((row) => ({
      id: row.id,
      box: numberOf(boxes, row.mailboxId),
      name: open("mail.label.name", row.id, row.name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function labelsOfThreads(
  db: DbOrTx,
  boxes: Mailbox[],
  threadIds: string[],
) {
  const [labels, links] = await Promise.all([
    listLabels(db, boxes),
    db
      .select()
      .from(threadLabel)
      .where(inArray(threadLabel.threadId, threadIds)),
  ]);
  return (id: string) => {
    const own = new Set(
      links.filter((link) => link.threadId === id).map((link) => link.labelId),
    );
    return labels.filter((item) => own.has(item.id));
  };
}

const UNREADABLE = {
  subject: "This thread cannot be read",
  preview: "",
  people: [],
  sentTo: [],
};

export async function threadViews(
  db: DbOrTx,
  boxes: Mailbox[],
  rows: Thread[],
): Promise<ThreadView[]> {
  if (rows.length === 0) return [];
  const threadIds = rows.map((row) => row.id);
  const [labelsOf, drafts] = await Promise.all([
    labelsOfThreads(db, boxes, threadIds),
    db
      .select({ threadId: message.threadId })
      .from(draft)
      .innerJoin(message, eq(message.id, draft.replyToId))
      .where(
        and(
          inArray(draft.mailboxId, idsOf(boxes)),
          inArray(message.threadId, threadIds),
        ),
      ),
  ]);
  return rows.map((row) => {
    let head;
    try {
      head = openHead(row);
    } catch (error) {
      if (!(error instanceof SealError)) throw error;
      console.error(error.message);
      head = UNREADABLE;
    }
    return {
      id: row.id,
      box: numberOf(boxes, row.mailboxId),
      subject: head.subject,
      preview: head.preview,
      people: head.people,
      sentTo: head.sentTo,
      place: row.place,
      unread: row.unread,
      messages: row.messages,
      hasFiles: row.hasFiles,
      at: row.lastMessageAt,
      labels: labelsOf(row.id),
      hasDraft: drafts.some((item) => item.threadId === row.id),
    };
  });
}

export async function listThreads(
  db: DbOrTx,
  boxes: Mailbox[],
  input: {
    folder: Folder;
    label?: string;
    unread?: boolean;
    before?: ThreadCursor;
    limit?: number;
  },
) {
  const { folder, unread, before, limit = PAGE } = input;
  const named = input.label?.trim().toLowerCase();
  const labels = named
    ? (await listLabels(db, boxes)).filter(
        (item) => item.name.toLowerCase() === named,
      )
    : [];
  const time = folder === "sent" ? thread.lastSentAt : thread.lastMessageAt;
  const rows = await db
    .select()
    .from(thread)
    .where(
      and(
        inArray(thread.mailboxId, idsOf(boxes)),
        named
          ? and(
              notInArray(thread.place, HIDDEN_PLACES),
              inArray(
                thread.id,
                db
                  .select({ id: threadLabel.threadId })
                  .from(threadLabel)
                  .where(
                    inArray(
                      threadLabel.labelId,
                      labels.map((item) => item.id),
                    ),
                  ),
              ),
            )
          : folder === "sent"
            ? and(
                notInArray(thread.place, HIDDEN_PLACES),
                isNotNull(thread.lastSentAt),
              )
            : eq(thread.place, folder),
        unread ? gt(thread.unread, 0) : undefined,
        before
          ? sql`(${time}, ${thread.id}) < (${before.at.toISOString()}::timestamptz, ${before.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(time), desc(thread.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    threads: await threadViews(db, boxes, page),
    next:
      last && rows.length > limit
        ? {
            at:
              (folder === "sent" ? last.lastSentAt : null) ??
              last.lastMessageAt,
            id: last.id,
          }
        : null,
  };
}

export async function mailCounts(db: DbOrTx, boxes: Mailbox[]) {
  const [[inbox], [drafts], [all]] = await Promise.all([
    db
      .select({ n: count() })
      .from(thread)
      .where(
        and(
          inArray(thread.mailboxId, idsOf(boxes)),
          eq(thread.place, "inbox"),
          gt(thread.unread, 0),
        ),
      ),
    db
      .select({ n: count() })
      .from(draft)
      .where(inArray(draft.mailboxId, idsOf(boxes))),
    db
      .select({ n: count() })
      .from(message)
      .where(inArray(message.mailboxId, idsOf(boxes))),
  ]);
  return { unread: inbox!.n, drafts: drafts!.n, messages: all!.n };
}

export const openMessageHead = (row: Pick<Message, "id" | "head">) =>
  openAs<MessageHead>("mail.message.head", row.id, row.head);

export const openFiles = (row: Pick<Message, "id" | "files">) =>
  openAs<MessageFile[]>("mail.message.files", row.id, row.files);

function messageView(row: Message): MessageView {
  return {
    id: row.id,
    head: openMessageHead(row),
    text: open("mail.message.text", row.id, row.text),
    hasHtml: row.html !== null,
    files: openFiles(row).flatMap((file, index) =>
      file.inline
        ? []
        : [{ index, name: file.name, type: file.type, size: file.size }],
    ),
    outgoing: row.outgoing,
    unread: row.unread,
    senderCheck: row.senderCheck,
    at: row.at,
  };
}

export async function getThread(db: DbOrTx, boxes: Mailbox[], id: string) {
  const [row] = await db
    .select()
    .from(thread)
    .where(and(inArray(thread.mailboxId, idsOf(boxes)), eq(thread.id, id)));
  if (!row) throw notFound("thread");
  const [views, messages] = await Promise.all([
    threadViews(db, boxes, [row]),
    db
      .select()
      .from(message)
      .where(eq(message.threadId, id))
      .orderBy(asc(message.at), asc(message.id)),
  ]);
  return { thread: views[0]!, messages: messages.map(messageView) };
}

export async function requireMessage(db: DbOrTx, box: Mailbox, id: string) {
  const [row] = await db
    .select()
    .from(message)
    .where(and(eq(message.mailboxId, box.id), eq(message.id, id)));
  if (!row) throw notFound("message");
  return row;
}

async function requireThreads(db: DbOrTx, box: Mailbox, ids: string[]) {
  const rows = await db
    .select({ id: thread.id, place: thread.place })
    .from(thread)
    .where(and(eq(thread.mailboxId, box.id), inArray(thread.id, ids)));
  if (rows.length !== new Set(ids).size) throw notFound("thread");
  return rows;
}

async function requireLabels(db: DbOrTx, box: Mailbox, ids: string[]) {
  if (ids.length === 0) return;
  const rows = await db
    .select({ id: label.id })
    .from(label)
    .where(and(eq(label.mailboxId, box.id), inArray(label.id, ids)));
  if (rows.length !== new Set(ids).size) throw notFound("label");
}

export async function updateThreads(
  db: Db,
  box: Mailbox,
  input: {
    ids: string[];
    place?: Place;
    unread?: boolean;
    addLabels?: string[];
    removeLabels?: string[];
  },
) {
  const { ids, place, unread, addLabels = [], removeLabels = [] } = input;
  await db.transaction(async (tx) => {
    const before = await requireThreads(tx, box, ids);
    await requireLabels(tx, box, [...addLabels, ...removeLabels]);
    if (place) {
      const wasSpam = before.filter((row) => row.place === "spam");
      if (place === "spam") await blockSenders(tx, box, ids);
      else if (place !== "trash" && wasSpam.length > 0)
        await unblockSenders(
          tx,
          box,
          wasSpam.map((row) => row.id),
        );
      await tx.update(thread).set({ place }).where(inArray(thread.id, ids));
    }
    if (unread === false) {
      await tx
        .update(message)
        .set({ unread: false })
        .where(and(inArray(message.threadId, ids), message.unread));
      await tx.update(thread).set({ unread: 0 }).where(inArray(thread.id, ids));
    }
    if (unread === true) {
      await tx.execute(sql`
        update mail.message set unread = true where id in (
          select distinct on (thread_id) id from mail.message
          where ${inArray(message.threadId, ids)} order by thread_id, at desc, id desc)`);
      await tx.execute(sql`
        update mail.thread set unread = (
          select count(*) from mail.message where message.thread_id = thread.id and message.unread)
        where ${inArray(thread.id, ids)}`);
    }
    if (addLabels.length > 0)
      await tx
        .insert(threadLabel)
        .values(
          ids.flatMap((threadId) =>
            addLabels.map((labelId) => ({ threadId, labelId })),
          ),
        )
        .onConflictDoNothing();
    if (removeLabels.length > 0)
      await tx
        .delete(threadLabel)
        .where(
          and(
            inArray(threadLabel.threadId, ids),
            inArray(threadLabel.labelId, removeLabels),
          ),
        );
  });
  publish(box);
}

export async function deleteThreads(db: Db, box: Mailbox, ids: string[]) {
  const rows = await requireThreads(db, box, ids);
  if (rows.some((row) => !HIDDEN_PLACES.includes(row.place)))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Move it to the trash first.",
    });
  const messages = await db
    .select({ id: message.id, mailboxId: message.mailboxId })
    .from(message)
    .where(inArray(message.threadId, ids));
  await db.delete(thread).where(inArray(thread.id, ids));
  for (const row of messages) await blobStore().remove(rawKey(row));
  publish(box);
}

export async function createLabel(db: Db, box: Mailbox, name: string) {
  const row = await ensureLabel(db, box, lookupHasher(box), name.trim());
  publish(box);
  return {
    id: row.id,
    box: box.number,
    name: open("mail.label.name", row.id, row.name),
  };
}

export async function renameLabel(
  db: Db,
  box: Mailbox,
  id: string,
  name: string,
) {
  await requireLabels(db, box, [id]);
  const nameKey = lookupHasher(box)("label", name.trim().toLowerCase());
  const [other] = await db
    .select({ id: label.id })
    .from(label)
    .where(and(eq(label.mailboxId, box.id), eq(label.nameKey, nameKey)));
  if (other && other.id !== id)
    throw new TRPCError({
      code: "CONFLICT",
      message: "You already have a label with this name.",
    });
  await db
    .update(label)
    .set({ name: seal("mail.label.name", id, name.trim()), nameKey })
    .where(eq(label.id, id));
  publish(box);
}

export async function deleteLabel(db: Db, box: Mailbox, id: string) {
  await requireLabels(db, box, [id]);
  await db.delete(label).where(eq(label.id, id));
  publish(box);
}
