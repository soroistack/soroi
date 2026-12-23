import type { BlockReason } from "~/features/blocks/block-reason";
import type { Db, DbOrTx } from "~/platform/db";
import { eq, sql } from "drizzle-orm";
import { block } from "~/features/blocks/server/schema";
import { recipient } from "~/features/campaigns/server/schema";
import { cancelMail, stopMail } from "~/features/sending/server/stop-mail";
import { findSender } from "~/features/settings/server/service";

const STOP_TEXT: Record<BlockReason, string> = {
  unsubscribed: "Unsubscribed",
  bounced: "The address does not work",
  complained: "Reported spam",
};

/**
 * Puts an address on the list of the workspace and stops its mail in every campaign, also one
 * that is being sent. Returns the mail that Soroi Send must cancel, for cancelMail.
 */
export async function blockAddress(
  tx: DbOrTx,
  workspaceId: string,
  address: string,
  reason: BlockReason,
  exceptId?: string,
) {
  await tx
    .insert(block)
    .values({ workspaceId, address, reason })
    .onConflictDoNothing();
  return stopMail(tx, workspaceId, address, STOP_TEXT[reason], exceptId);
}

/** The person behind an unsubscribe link. The link needs no login: its id cannot be guessed. */
export async function findUnsubscribe(db: DbOrTx, recipientId: string) {
  const [row] = await db
    .select({
      id: recipient.id,
      workspaceId: recipient.workspaceId,
      address: recipient.address,
      blockId: block.id,
    })
    .from(recipient)
    .leftJoin(
      block,
      sql`${block.workspaceId} = ${recipient.workspaceId} and ${block.address} = ${recipient.address}`,
    )
    .where(eq(recipient.id, recipientId));
  if (!row) return null;
  const sender = await findSender(db, row.workspaceId);
  return { ...row, fromName: sender?.fromName ?? "" };
}

export async function unsubscribe(db: Db, recipientId: string) {
  const row = await findUnsubscribe(db, recipientId);
  if (!row) return false;
  const stopped = await db.transaction(async (tx) => {
    await tx
      .update(recipient)
      .set({
        unsubscribedAt: sql`coalesce(${recipient.unsubscribedAt}, now())`,
      })
      .where(eq(recipient.id, row.id));
    return blockAddress(
      tx,
      row.workspaceId,
      row.address,
      "unsubscribed",
      row.id,
    );
  });
  await cancelMail(db, stopped);
  return true;
}
