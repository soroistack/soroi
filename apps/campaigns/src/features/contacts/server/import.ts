import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { block } from "~/features/blocks/server/schema";
import { normalizeAddress } from "~/features/contacts/address";
import { contact } from "~/features/contacts/server/schema";

const CHUNK = 500;

export type ImportRow = {
  address: string;
  name: string;
  tags: string[];
  // Null when the person never agreed to get mail.
  consentAt: Date | null;
};

/**
 * Adds new people and fills in known ones. It never takes anything away: a name, a tag and the
 * first consent stay. Blocked people are saved and stay blocked.
 */
export async function importContacts(
  db: Db,
  actor: Actor,
  input: { rows: ImportRow[]; consentSource: string },
) {
  const { workspaceId } = actor;
  const byAddress = new Map<string, ImportRow>();
  const invalid: string[] = [];
  for (const row of input.rows) {
    const address = normalizeAddress(row.address);
    if (!address) {
      invalid.push(row.address);
      continue;
    }
    const earlier = byAddress.get(address);
    byAddress.set(address, {
      address,
      name: earlier?.name || row.name.trim(),
      tags: [...new Set([...(earlier?.tags ?? []), ...row.tags])],
      consentAt: earlier?.consentAt ?? row.consentAt,
    });
  }
  const people = [...byAddress.values()];
  let added = 0;
  let blocked = 0;
  await db.transaction(async (tx) => {
    for (let at = 0; at < people.length; at += CHUNK) {
      const chunk = people.slice(at, at + CHUNK);
      const rows = await tx
        .insert(contact)
        .values(
          chunk.map((row) => ({
            ...row,
            workspaceId,
            consentSource: row.consentAt ? input.consentSource.trim() : "",
          })),
        )
        .onConflictDoUpdate({
          target: [contact.workspaceId, contact.address],
          set: {
            name: sql`coalesce(nullif(${contact.name}, ''), excluded.name)`,
            tags: sql`array(select distinct unnest(${contact.tags} || excluded.tags) order by 1)`,
            consentAt: sql`coalesce(${contact.consentAt}, excluded.consent_at)`,
            consentSource: sql`case when ${contact.consentAt} is null then excluded.consent_source else ${contact.consentSource} end`,
          },
        })
        // xmax is 0 only for a new row.
        .returning({ isNew: sql<boolean>`xmax = 0` });
      added += rows.filter((row) => row.isNew).length;
      const [found] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(block)
        .where(
          and(
            eq(block.workspaceId, workspaceId),
            inArray(
              block.address,
              chunk.map((row) => row.address),
            ),
          ),
        );
      blocked += found!.count;
    }
  });
  return {
    added,
    updated: people.length - added,
    blocked,
    noConsent: people.filter((row) => !row.consentAt).length,
    invalid,
  };
}
