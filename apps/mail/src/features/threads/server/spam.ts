import type { Mailbox } from "~/features/mailbox/server/schema";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
import { lookupHasher, ownAddresses } from "~/features/mailbox/server/service";
import { message, spamSender } from "~/features/threads/server/schema";
import { openMessageHead } from "~/features/threads/server/service";

async function sendersOf(db: DbOrTx, box: Mailbox, threadIds: string[]) {
  const rows = await db
    .select({ id: message.id, head: message.head })
    .from(message)
    .where(
      and(inArray(message.threadId, threadIds), eq(message.outgoing, false)),
    );
  const own = ownAddresses(box);
  const hash = lookupHasher(box);
  const addresses = new Set(
    rows.map((row) => openMessageHead(row).from.address.toLowerCase()),
  );
  return [...addresses]
    .filter((address) => address && !own.has(address))
    .map((address) => hash("sender", address));
}

export async function blockSenders(
  db: DbOrTx,
  box: Mailbox,
  threadIds: string[],
) {
  const keys = await sendersOf(db, box, threadIds);
  if (keys.length > 0)
    await db
      .insert(spamSender)
      .values(keys.map((senderKey) => ({ mailboxId: box.id, senderKey })))
      .onConflictDoNothing();
}

export async function unblockSenders(
  db: DbOrTx,
  box: Mailbox,
  threadIds: string[],
) {
  const keys = await sendersOf(db, box, threadIds);
  await db
    .delete(spamSender)
    .where(
      and(
        eq(spamSender.mailboxId, box.id),
        inArray(spamSender.senderKey, keys),
      ),
    );
}

export async function isBlocked(db: DbOrTx, box: Mailbox, address: string) {
  const [row] = await db
    .select({ senderKey: spamSender.senderKey })
    .from(spamSender)
    .where(
      and(
        eq(spamSender.mailboxId, box.id),
        eq(
          spamSender.senderKey,
          lookupHasher(box)("sender", address.toLowerCase()),
        ),
      ),
    );
  return row !== undefined;
}
