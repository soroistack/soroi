import type { SuppressionReason } from "~/features/suppressions/server/schema";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { addressKey, parseMailbox } from "~/features/emails/server/address";
import { suppression } from "~/features/suppressions/server/schema";
import { requireAdmin } from "~/platform/actor";

const LIST_LIMIT = 200;

export async function listSuppressions(
  db: DbOrTx,
  actor: Actor,
  query?: string,
) {
  const text = query?.trim().toLowerCase();
  return db
    .select()
    .from(suppression)
    .where(
      and(
        eq(suppression.workspaceId, actor.workspaceId),
        text ? sql`position(${text} in ${suppression.address}) > 0` : undefined,
      ),
    )
    .orderBy(desc(suppression.createdAt))
    .limit(LIST_LIMIT);
}

/** The addresses in the list, out of the given ones, in the form of `addressKey`. */
export async function suppressedAmong(
  db: DbOrTx,
  workspaceId: string,
  addresses: string[],
) {
  const rows = await db
    .select({ address: suppression.address, reason: suppression.reason })
    .from(suppression)
    .where(
      and(
        eq(suppression.workspaceId, workspaceId),
        inArray(suppression.address, addresses.map(addressKey)),
      ),
    );
  return new Map(rows.map((row) => [row.address, row.reason]));
}

export async function suppressAddress(
  tx: DbOrTx,
  input: {
    workspaceId: string;
    address: string;
    reason: SuppressionReason;
    emailId: string | null;
  },
) {
  await tx
    .insert(suppression)
    .values({ ...input, address: addressKey(input.address) })
    .onConflictDoUpdate({
      target: [suppression.workspaceId, suppression.address],
      set: { reason: input.reason, emailId: input.emailId },
      // A manual entry becomes permanent when the address bounces or complains later.
      setWhere: sql`${suppression.reason} = 'manual'`,
    });
}

export async function addSuppression(
  db: DbOrTx,
  actor: Actor,
  address: string,
) {
  requireAdmin(actor);
  const box = parseMailbox(address);
  if (!box) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Give one e-mail address, like mari@example.com.",
    });
  }
  await suppressAddress(db, {
    workspaceId: actor.workspaceId,
    address: box.address,
    reason: "manual",
    emailId: null,
  });
  return addressKey(box.address);
}

/** Only a manual entry can go. A bounced or complained address is never mailed again. */
export async function removeSuppression(db: DbOrTx, actor: Actor, id: string) {
  requireAdmin(actor);
  const [row] = await db
    .delete(suppression)
    .where(
      and(
        eq(suppression.id, id),
        eq(suppression.workspaceId, actor.workspaceId),
        eq(suppression.reason, "manual"),
      ),
    )
    .returning();
  if (!row) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Only addresses you added yourself can be removed.",
    });
  }
}
