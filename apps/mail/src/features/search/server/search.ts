import type { Address } from "~/features/inbound/server/parse-mail";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { MailQuery } from "~/features/search/server/query";
import type { ThreadCursor } from "~/features/threads/server/service";
import type { DbOrTx } from "~/platform/db";
import { SealError } from "@soroi/encryption";
import { and, desc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import { fold, parseQuery } from "~/features/search/server/query";
import { message, thread } from "~/features/threads/server/schema";
import {
  openMessageHead,
  threadViews,
} from "~/features/threads/server/service";
import { open } from "~/platform/sealed";

const STEP = 300;
const MAX_THREADS = 30;
const MAX_TIME = 1500;

const people = (list: Address[]) =>
  fold(list.map((item) => `${item.name} ${item.address}`).join(" "));

function matches(
  row: Pick<typeof message.$inferSelect, "id" | "head" | "text">,
  query: MailQuery,
) {
  const head = openMessageHead(row);
  const from = people([head.from]);
  const to = people([...head.to, ...head.cc]);
  const subject = fold(head.subject);
  if (
    !query.from.every((word) => from.includes(word)) ||
    !query.to.every((word) => to.includes(word)) ||
    !query.subject.every((word) => subject.includes(word))
  )
    return false;
  const missing = query.words.filter(
    (word) => ![from, to, subject].some((part) => part.includes(word)),
  );
  if (missing.length === 0) return true;
  const text = fold(open("mail.message.text", row.id, row.text));
  return missing.every((word) => text.includes(word));
}

/**
 * Finds threads by opening messages in memory, the newest first. The text is sealed and has no index on
 * purpose (docs/plans/encryption-at-rest.md). It stops after 1.5 seconds and says how far it came:
 * `next` goes on from there.
 */
export async function searchThreads(
  db: DbOrTx,
  box: Mailbox,
  text: string,
  before?: ThreadCursor,
) {
  const query = parseQuery(text);
  const stopAt = Date.now() + MAX_TIME;
  const found: string[] = [];
  let cursor = before ?? null;
  for (;;) {
    const rows = await db
      .select({
        id: message.id,
        threadId: message.threadId,
        head: message.head,
        text: message.text,
        at: message.at,
      })
      .from(message)
      .innerJoin(thread, eq(thread.id, message.threadId))
      .where(
        and(
          eq(message.mailboxId, box.id),
          ne(thread.place, "trash"),
          query.hasFile ? eq(message.hasFiles, true) : undefined,
          query.before ? lt(message.at, query.before) : undefined,
          query.after ? gte(message.at, query.after) : undefined,
          cursor
            ? sql`(${message.at}, ${message.id}) < (${cursor.at.toISOString()}::timestamptz, ${cursor.id}::uuid)`
            : undefined,
        ),
      )
      .orderBy(desc(message.at), desc(message.id))
      .limit(STEP);
    for (const row of rows) {
      cursor = { at: row.at, id: row.id };
      if (found.includes(row.threadId)) continue;
      try {
        if (matches(row, query)) found.push(row.threadId);
      } catch (error) {
        if (!(error instanceof SealError)) throw error;
        console.error(error.message);
      }
      if (found.length === MAX_THREADS) break;
    }
    if (rows.length < STEP && found.length < MAX_THREADS) cursor = null;
    if (!cursor || found.length === MAX_THREADS || Date.now() > stopAt) break;
  }
  const rows =
    found.length > 0
      ? await db.select().from(thread).where(inArray(thread.id, found))
      : [];
  const views = await threadViews(db, box, rows);
  return {
    threads: found.flatMap((id) => views.find((view) => view.id === id) ?? []),
    next: cursor,
  };
}
