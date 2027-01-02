import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { sql } from "drizzle-orm";
import { normalizeAddress } from "~/features/contacts/address";
import { contact } from "~/features/contacts/server/schema";

const CHUNK = 500;

export type ImportRow = {
  address: string;
  name: string;
  tags: string[];
  consentAt: Date | null;
};

export async function importContacts(
  db: Db,
  actor: Actor,
  input: { rows: ImportRow[]; consentSource: string },
) {
  const { workspaceId } = actor;
  const byAddress = new Map<string, ImportRow>();
  for (const row of input.rows) {
    const address = normalizeAddress(row.address);
    if (!address) continue;
    const earlier = byAddress.get(address);
    byAddress.set(address, {
      address,
      name: earlier?.name || row.name.trim(),
      tags: [...new Set([...(earlier?.tags ?? []), ...row.tags])],
      consentAt: earlier?.consentAt ?? row.consentAt,
    });
  }
  const people = [...byAddress.values()];
  await db.transaction(async (tx) => {
    for (let at = 0; at < people.length; at += CHUNK) {
      const chunk = people.slice(at, at + CHUNK);
      await tx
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
        });
    }
  });
}
