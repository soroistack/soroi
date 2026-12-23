import type { Db, DbOrTx } from "~/platform/db";
import { and, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { recipient } from "~/features/campaigns/server/schema";
import { findSender, sendClientOf } from "~/features/settings/server/service";

// Soroi Send forgets an idempotency key after 24 hours. Before that a second call is harmless.
export const KEY_HOURS = 23;

/**
 * Stops every mail that did not reach the address yet, in all campaigns. Mail that Soroi Send may
 * have becomes "canceling". Call cancelMail with the result after the transaction.
 */
export async function stopMail(
  tx: DbOrTx,
  workspaceId: string,
  address: string,
  reason: string,
  exceptId?: string,
) {
  const rows = await tx
    .update(recipient)
    .set({
      status: sql`case when ${recipient.status} = 'waiting' then 'skipped' else 'canceling' end`,
      reason,
      leaseUntil: null,
    })
    .where(
      and(
        eq(recipient.workspaceId, workspaceId),
        eq(recipient.address, address),
        inArray(recipient.status, ["waiting", "posting", "accepted"]),
        exceptId ? ne(recipient.id, exceptId) : undefined,
      ),
    )
    .returning({ id: recipient.id, status: recipient.status });
  return rows.filter((row) => row.status === "canceling").map((row) => row.id);
}

/**
 * Takes stopped mail out of the queue of Soroi Send. What fails here is tried again by the
 * worker, so nothing depends on this call going through.
 */
export async function cancelMail(db: Db, ids: string[]) {
  if (!ids.length) return;
  // Too old to ask for: the mail left Send's queue long ago.
  await db
    .update(recipient)
    .set({ status: "accepted", reason: "" })
    .where(
      and(
        inArray(recipient.id, ids),
        eq(recipient.status, "canceling"),
        lt(recipient.postedAt, sql`now() - ${`${KEY_HOURS} hours`}::interval`),
      ),
    );
  const rows = await db
    .update(recipient)
    .set({ leaseUntil: sql`now() + interval '30 seconds'` })
    .where(and(inArray(recipient.id, ids), eq(recipient.status, "canceling")))
    .returning({ id: recipient.id, workspaceId: recipient.workspaceId });
  await Promise.all(
    rows.map(async (row) => {
      try {
        const client = sendClientOf(await findSender(db, row.workspaceId));
        if (!client) return;
        const canceled = await client.cancel(row.id);
        await db
          .update(recipient)
          .set(
            canceled
              ? { status: "skipped" }
              : { status: "accepted", reason: "" },
          )
          .where(
            and(eq(recipient.id, row.id), eq(recipient.status, "canceling")),
          );
      } catch (error) {
        console.error(`Canceling mail ${row.id} failed`, error);
      }
    }),
  );
}
