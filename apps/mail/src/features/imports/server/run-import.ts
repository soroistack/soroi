import type { MboxMessage } from "~/features/imports/server/mbox";
import type { MailImport } from "~/features/imports/server/schema";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { Db } from "~/platform/db";
import { eq } from "drizzle-orm";
import { PART_BYTES } from "~/features/imports/part-size";
import { readGmailLabels } from "~/features/imports/server/gmail-labels";
import { splitMbox } from "~/features/imports/server/mbox";
import { mailImport } from "~/features/imports/server/schema";
import { hexId, parseMessage } from "~/features/inbound/server/parse-mail";
import { publish } from "~/features/live/server/live-bus";
import { mailbox } from "~/features/mailbox/server/schema";
import { forwardingOf, googleOf } from "~/features/mailbox/server/service";
import { blobStore, getSealed } from "~/features/storage/server/blob-store";
import { fileMessage } from "~/features/threads/server/file-message";

const SAVE_EVERY = 50;

export const partKey = (
  row: Pick<MailImport, "mailboxId" | "id">,
  part: number,
) => `${row.mailboxId}/import/${row.id}/${part}`;

// One import at a time in this process, so a large file does not take the whole server.
let queue: Promise<void> = Promise.resolve();

export function queueImport(db: Db, id: string) {
  queue = queue.then(() => runImport(db, id));
  return queue;
}

async function* readParts(row: MailImport): AsyncGenerator<Buffer> {
  for (
    let part = Math.floor(row.readBytes / PART_BYTES);
    part < row.parts;
    part += 1
  ) {
    const bytes = await getSealed(partKey(row, part));
    if (!bytes) throw new Error(`Part ${part} of import ${row.id} is gone.`);
    yield bytes.subarray(Math.max(0, row.readBytes - part * PART_BYTES));
  }
}

function dateOf(separator: string) {
  const date = new Date(separator.replace(/^From \S+\s+/, ""));
  return Number.isNaN(date.getTime()) ? null : date;
}

async function importMessage(
  db: Db,
  box: Mailbox,
  own: Set<string>,
  { separator, raw }: MboxMessage,
): Promise<"added" | "duplicates" | "skipped"> {
  const parsed = await parseMessage(raw);
  const meaning = readGmailLabels(parsed.gmailLabels);
  if (meaning.draft) return "skipped";
  const now = new Date();
  const date = parsed.date ?? dateOf(separator) ?? now;
  const { added } = await fileMessage(db, box, parsed, raw, {
    at: date > now ? now : date,
    outgoing: meaning.sent || own.has(parsed.head.from.address),
    unread: meaning.unread,
    place: meaning.place,
    labels: meaning.labels,
    copyOfGmailId: hexId(/^From (\d+)@/.exec(separator)?.[1]),
  });
  return added ? "added" : "duplicates";
}

/** Reads an uploaded file into the mailbox. After a restart it goes on from the last saved place. */
export async function runImport(db: Db, id: string) {
  const [found] = await db
    .select()
    .from(mailImport)
    .innerJoin(mailbox, eq(mailbox.id, mailImport.mailboxId))
    .where(eq(mailImport.id, id));
  if (!found || found.import.state !== "running") return;
  const { import: row, mailbox: box } = found;
  const own = new Set(
    [googleOf(box)?.email, forwardingOf(box)?.email].filter(
      (address) => address !== undefined,
    ),
  );
  const { added, duplicates, skipped, readBytes } = row;
  const progress = { added, duplicates, skipped, readBytes };
  const save = async (state: MailImport["state"]) => {
    await db
      .update(mailImport)
      .set({ ...progress, state })
      .where(eq(mailImport.id, id));
    publish(box.id, {});
  };
  try {
    let sinceSave = 0;
    for await (const item of splitMbox(readParts(row), row.readBytes)) {
      if (!item) {
        progress.skipped += 1;
        continue;
      }
      try {
        progress[await importMessage(db, box, own, item)] += 1;
      } catch (error) {
        console.error(`Import ${id}: a message was skipped`, error);
        progress.skipped += 1;
      }
      progress.readBytes = item.end;
      sinceSave += 1;
      if (sinceSave === SAVE_EVERY) {
        sinceSave = 0;
        await save("running");
      }
    }
    progress.readBytes = row.size;
    await save("done");
  } catch (error) {
    console.error(`Import ${id} stopped`, error);
    await save("failed").catch(() => {});
  }
  for (let part = 0; part < row.parts; part += 1)
    await blobStore()
      .remove(partKey(row, part))
      .catch((error: unknown) => console.error(error));
}
