import { createHash, randomUUID } from "node:crypto";
import type { Stored } from "@soroi/encryption";
import type {
  Address,
  ParsedMessage,
} from "~/features/inbound/server/parse-mail";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { Hasher } from "~/features/mailbox/server/service";
import type { Message, Place, Thread } from "~/features/threads/server/schema";
import type { Db, DbOrTx } from "~/platform/db";
import {
  and,
  arrayContains,
  between,
  desc,
  eq,
  gte,
  inArray,
  or,
  sql,
} from "drizzle-orm";
import { publish } from "~/features/live/server/live-bus";
import { lookupHasher } from "~/features/mailbox/server/service";
import { blobStore, putSealed } from "~/features/storage/server/blob-store";
import {
  label,
  message,
  thread,
  threadLabel,
} from "~/features/threads/server/schema";
import { openAs, seal } from "~/platform/sealed";

export interface ThreadHead {
  subject: string;
  firstAt: string;
  preview: string;
  people: (Address & { me: boolean })[];
  sentTo: Address[];
}

export interface FileOptions {
  at: Date;
  outgoing: boolean;
  unread: boolean;
  place: Place;
  labels?: string[];
  senderCheck?: Message["senderCheck"];
  gmailId?: string;
  copyOfGmailId?: string | null;
  threadId?: string;
}

const MAX_THREAD_PEOPLE = 20;
const PREVIEW_LENGTH = 160;
const ANSWER_DAYS = 90;
const COPY_MINUTES = 10;
const RANK: Record<Place, number> = { trash: 0, spam: 1, archive: 2, inbox: 3 };

export const rawKey = (row: { mailboxId: string; id: string }) =>
  `${row.mailboxId}/${row.id}`;

export const openHead = (row: { id: string; head: Stored<string> }) =>
  openAs<ThreadHead>("mail.thread.head", row.id, row.head);

export function plainSubject(subject: string) {
  return subject
    .replace(/^(\s*(re|fwd?|vs|ed|sv|aw|wg|tr)\s*(\[\d+\])?\s*:)+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function previewOf(text: string) {
  const own = text
    .slice(0, 4000)
    .split("\n")
    .filter((line) => !line.startsWith(">"))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(own).slice(0, PREVIEW_LENGTH).join("");
}

function headOf(parsed: ParsedMessage, options: FileOptions): ThreadHead {
  return {
    subject: parsed.head.subject,
    firstAt: options.at.toISOString(),
    preview: previewOf(parsed.text),
    people: [{ ...parsed.head.from, me: options.outgoing }],
    sentTo: options.outgoing ? parsed.head.to.slice(0, 5) : [],
  };
}

function joinHeads(
  a: { head: ThreadHead; lastAt: Date },
  b: { head: ThreadHead; lastAt: Date },
): ThreadHead {
  const [first, second] = a.head.firstAt <= b.head.firstAt ? [a, b] : [b, a];
  const last = a.lastAt > b.lastAt ? a : b;
  const unique = <T extends Address>(list: T[], max: number) =>
    [...new Map(list.map((item) => [item.address, item])).values()].slice(
      0,
      max,
    );
  return {
    subject: first.head.subject,
    firstAt: first.head.firstAt,
    preview: last.head.preview,
    people: unique(
      [...first.head.people, ...second.head.people],
      MAX_THREAD_PEOPLE,
    ),
    sentTo: unique([...a.head.sentTo, ...b.head.sentTo], 5),
  };
}

interface Links {
  idKey: string;
  refKeys: string[];
  subjectKey: string;
  gmailThreadId: string | null;
}

async function findThreads(
  tx: DbOrTx,
  box: Mailbox,
  links: Links,
  parsed: ParsedMessage,
): Promise<Thread[]> {
  const related = tx
    .select({ id: message.threadId })
    .from(message)
    .where(
      and(
        eq(message.mailboxId, box.id),
        or(
          links.refKeys.length > 0
            ? inArray(message.idKey, links.refKeys)
            : undefined,
          arrayContains(message.refKeys, [links.idKey]),
        ),
      ),
    );
  const found = await tx
    .select()
    .from(thread)
    .where(
      and(
        eq(thread.mailboxId, box.id),
        or(
          links.gmailThreadId
            ? eq(thread.gmailThreadId, links.gmailThreadId)
            : undefined,
          inArray(thread.id, related),
        ),
      ),
    )
    .orderBy(thread.lastMessageAt);
  const same = links.gmailThreadId
    ? found.find((row) => row.gmailThreadId === links.gmailThreadId)
    : found.find((row) => row.gmailThreadId);
  const loose = found.filter((row) => !row.gmailThreadId);
  if (same) return [same, ...loose];
  if (loose.length > 0) return loose;
  const answered =
    links.refKeys.length > 0
      ? await threadOfSentMail(tx, box, links.subjectKey, parsed.head.from)
      : null;
  return answered ? [answered] : [];
}

async function answeredThreads(
  tx: DbOrTx,
  box: Mailbox,
  links: Links,
  threadId: string,
) {
  const rows = await tx
    .select()
    .from(thread)
    .where(
      and(
        eq(thread.mailboxId, box.id),
        or(
          eq(thread.id, threadId),
          links.gmailThreadId
            ? eq(thread.gmailThreadId, links.gmailThreadId)
            : undefined,
        ),
      ),
    );
  const answered = rows.filter((row) => row.id === threadId);
  return answered[0]?.gmailThreadId
    ? answered
    : [...answered, ...rows.filter((row) => row.id !== threadId)];
}

async function threadOfSentMail(
  tx: DbOrTx,
  box: Mailbox,
  subjectKey: string,
  from: Address,
) {
  const since = new Date(Date.now() - ANSWER_DAYS * 24 * 60 * 60 * 1000);
  const rows = await tx
    .select()
    .from(thread)
    .where(
      and(
        eq(thread.mailboxId, box.id),
        eq(thread.subjectKey, subjectKey),
        gte(thread.lastSentAt, since),
      ),
    )
    .orderBy(desc(thread.lastSentAt))
    .limit(5);
  return (
    rows.find((row) =>
      openHead(row).sentTo.some((to) => to.address === from.address),
    ) ?? null
  );
}

async function addLabels(
  tx: DbOrTx,
  box: Mailbox,
  hash: Hasher,
  threadId: string,
  names: string[],
) {
  for (const name of names) {
    const row = await ensureLabel(tx, box, hash, name);
    await tx
      .insert(threadLabel)
      .values({ threadId, labelId: row.id })
      .onConflictDoNothing();
  }
}

export async function ensureLabel(
  tx: DbOrTx,
  box: Mailbox,
  hash: Hasher,
  name: string,
) {
  const nameKey = hash("label", name.toLowerCase());
  const same = and(eq(label.mailboxId, box.id), eq(label.nameKey, nameKey));
  const [found] = await tx.select().from(label).where(same);
  if (found) return found;
  const id = randomUUID();
  await tx
    .insert(label)
    .values({
      id,
      mailboxId: box.id,
      name: seal("mail.label.name", id, name),
      nameKey,
    })
    .onConflictDoNothing();
  const [made] = await tx.select().from(label).where(same);
  return made!;
}

export async function fileMessage(
  db: Db,
  box: Mailbox,
  parsed: ParsedMessage,
  raw: Buffer,
  options: FileOptions,
): Promise<{ added: boolean; threadId: string }> {
  const hash = lookupHasher(box);
  const links: Links = {
    idKey: hash(
      "id",
      parsed.head.messageId ??
        `raw:${createHash("sha256").update(raw).digest("hex")}`,
    ),
    refKeys: parsed.head.references.map((id) => hash("id", id)),
    subjectKey: hash("subject", plainSubject(parsed.head.subject)),
    gmailThreadId: parsed.gmailThreadId,
  };
  const known = await findDuplicate(db, box, links.idKey, options);
  if (known) return known;

  const id = randomUUID();
  const key = rawKey({ mailboxId: box.id, id });
  await putSealed(key, raw);
  let result: { added: boolean; threadId: string };
  try {
    result = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${box.id}, 0))`,
      );
      const twin = await findDuplicate(tx, box, links.idKey, options);
      if (twin) return twin;
      const threadId = await joinThread(tx, box, links, parsed, options);
      const files = parsed.files.some((file) => !file.inline);
      await tx.insert(message).values({
        id,
        mailboxId: box.id,
        threadId,
        idKey: links.idKey,
        refKeys: links.refKeys,
        gmailId: options.gmailId ?? null,
        head: seal("mail.message.head", id, parsed.head),
        text: seal("mail.message.text", id, parsed.text),
        html: parsed.html ? seal("mail.message.html", id, parsed.html) : null,
        files: seal("mail.message.files", id, parsed.files),
        hasFiles: files,
        outgoing: options.outgoing,
        unread: options.unread,
        senderCheck: options.senderCheck ?? null,
        size: raw.length,
        at: options.at,
      });
      await addLabels(tx, box, hash, threadId, options.labels ?? []);
      return { added: true, threadId };
    });
  } catch (error) {
    await blobStore().remove(key);
    throw error;
  }
  if (!result.added) await blobStore().remove(key);
  publish(box);
  return result;
}

async function findDuplicate(
  db: DbOrTx,
  box: Mailbox,
  idKey: string,
  options: FileOptions,
) {
  const [row] = await db
    .select({ threadId: message.threadId, outgoing: message.outgoing })
    .from(message)
    .where(
      and(
        eq(message.mailboxId, box.id),
        or(
          eq(message.idKey, idKey),
          options.copyOfGmailId
            ? and(
                eq(message.gmailId, options.copyOfGmailId),
                between(
                  message.at,
                  new Date(options.at.getTime() - COPY_MINUTES * 60_000),
                  new Date(options.at.getTime() + COPY_MINUTES * 60_000),
                ),
              )
            : undefined,
        ),
      ),
    )
    .limit(1);
  if (!row) return null;
  if (row.outgoing && !options.outgoing && options.place === "inbox")
    await db
      .update(thread)
      .set({ place: "inbox" })
      .where(eq(thread.id, row.threadId));
  return { added: false, threadId: row.threadId };
}

async function joinThread(
  tx: DbOrTx,
  box: Mailbox,
  links: Links,
  parsed: ParsedMessage,
  options: FileOptions,
) {
  const added = {
    head: headOf(parsed, options),
    place: options.place,
    unread: options.unread ? 1 : 0,
    messages: 1,
    hasFiles: parsed.files.some((file) => !file.inline),
    lastMessageAt: options.at,
    lastSentAt: options.outgoing ? options.at : null,
  };
  const [keep, ...others] = options.threadId
    ? await answeredThreads(tx, box, links, options.threadId)
    : await findThreads(tx, box, links, parsed);
  if (!keep) {
    const id = randomUUID();
    await tx.insert(thread).values({
      id,
      mailboxId: box.id,
      ...added,
      head: seal("mail.thread.head", id, added.head),
      subjectKey: links.subjectKey,
      gmailThreadId: links.gmailThreadId,
    });
    return id;
  }
  const parts = [keep, ...others].map((row) => ({
    ...row,
    head: openHead(row),
  }));
  const joined = parts.reduce<typeof added>(
    (sum, part) => ({
      head: joinHeads(
        { head: sum.head, lastAt: sum.lastMessageAt },
        { head: part.head, lastAt: part.lastMessageAt },
      ),
      place: RANK[part.place] > RANK[sum.place] ? part.place : sum.place,
      unread: sum.unread + part.unread,
      messages: sum.messages + part.messages,
      hasFiles: sum.hasFiles || part.hasFiles,
      lastMessageAt: later(sum.lastMessageAt, part.lastMessageAt)!,
      lastSentAt: later(sum.lastSentAt, part.lastSentAt),
    }),
    added,
  );
  if (others.length > 0) {
    const ids = others.map((row) => row.id);
    await tx
      .update(message)
      .set({ threadId: keep.id })
      .where(inArray(message.threadId, ids));
    await tx.execute(sql`
      insert into mail.thread_label (thread_id, label_id)
      select ${keep.id}, label_id from mail.thread_label where ${inArray(threadLabel.threadId, ids)}
      on conflict do nothing`);
    await tx.delete(thread).where(inArray(thread.id, ids));
  }
  await tx
    .update(thread)
    .set({
      ...joined,
      head: seal("mail.thread.head", keep.id, joined.head),
      gmailThreadId: keep.gmailThreadId ?? links.gmailThreadId,
    })
    .where(eq(thread.id, keep.id));
  return keep.id;
}

function later(a: Date | null, b: Date | null) {
  if (!a || !b) return a ?? b;
  return a > b ? a : b;
}
