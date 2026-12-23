import type { DbOrTx } from "~/platform/db";
import { and, arrayOverlaps, eq, isNull, sql } from "drizzle-orm";
import { block } from "~/features/blocks/server/schema";
import { contact } from "~/features/contacts/server/schema";

export const sameAddress = and(
  eq(block.workspaceId, contact.workspaceId),
  eq(block.address, contact.address),
);

function inTags(workspaceId: string, tags: string[]) {
  return and(
    eq(contact.workspaceId, workspaceId),
    tags.length ? arrayOverlaps(contact.tags, tags) : undefined,
  );
}

/** The people with these tags who agreed to get mail and are not blocked. */
export function mailable(tx: DbOrTx, workspaceId: string, tags: string[]) {
  return tx
    .select({ address: contact.address })
    .from(contact)
    .leftJoin(block, sameAddress)
    .where(
      and(
        inTags(workspaceId, tags),
        isNull(block.id),
        sql`${contact.consentAt} is not null`,
      ),
    );
}

export async function countAudience(
  db: DbOrTx,
  workspaceId: string,
  tags: string[],
) {
  const [row] = await db
    .select({
      mailable: sql<number>`count(*) filter (where ${block.id} is null and ${contact.consentAt} is not null)::int`,
      blocked: sql<number>`count(${block.id})::int`,
      noConsent: sql<number>`count(*) filter (where ${block.id} is null and ${contact.consentAt} is null)::int`,
    })
    .from(contact)
    .leftJoin(block, sameAddress)
    .where(inTags(workspaceId, tags));
  return row!;
}
