import type { ContactStatus } from "~/features/contacts/contact-status";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  and,
  arrayContains,
  asc,
  desc,
  eq,
  isNotNull,
  isNull,
  sql,
} from "drizzle-orm";
import { block } from "~/features/blocks/server/schema";
import { normalizeAddress } from "~/features/contacts/address";
import { contactStatus } from "~/features/contacts/contact-status";
import { sameAddress } from "~/features/contacts/server/audience";
import { contact } from "~/features/contacts/server/schema";
import { cancelMail, stopMail } from "~/features/sending/server/stop-mail";

const PAGE = 100;

function hasStatus(status: ContactStatus) {
  if (status === "subscribed")
    return and(isNull(block.id), isNotNull(contact.consentAt));
  if (status === "no-consent")
    return and(isNull(block.id), isNull(contact.consentAt));
  return eq(block.reason, status);
}

export async function listContacts(
  db: DbOrTx,
  actor: Actor,
  filter: {
    query?: string;
    tag?: string;
    status?: ContactStatus;
    offset: number;
  },
) {
  const text = filter.query?.trim().toLowerCase();
  const rows = await db
    .select({
      person: {
        id: contact.id,
        address: contact.address,
        name: contact.name,
        tags: contact.tags,
        consentAt: contact.consentAt,
        consentSource: contact.consentSource,
      },
      blocked: block.reason,
      total: sql<number>`count(*) over ()::int`,
    })
    .from(contact)
    .leftJoin(block, sameAddress)
    .where(
      and(
        eq(contact.workspaceId, actor.workspaceId),
        text
          ? sql`position(${text} in lower(${contact.address} || ' ' || ${contact.name})) > 0`
          : undefined,
        filter.tag ? arrayContains(contact.tags, [filter.tag]) : undefined,
        filter.status ? hasStatus(filter.status) : undefined,
      ),
    )
    .orderBy(desc(contact.createdAt), asc(contact.address))
    .limit(PAGE)
    .offset(filter.offset);
  return {
    total: rows[0]?.total ?? 0,
    contacts: rows.map(({ person, blocked }) => ({
      ...person,
      status: contactStatus({ blocked, consentAt: person.consentAt }),
    })),
  };
}

export type ContactItem = Awaited<
  ReturnType<typeof listContacts>
>["contacts"][number];

export async function listTags(db: DbOrTx, actor: Actor) {
  const { rows } = await db.execute<{ tag: string }>(
    sql`select distinct unnest(${contact.tags}) as tag from ${contact} where ${contact.workspaceId} = ${actor.workspaceId} order by tag`,
  );
  return rows.map((row) => row.tag);
}

export async function addContact(
  db: DbOrTx,
  actor: Actor,
  input: {
    address: string;
    name: string;
    tags: string[];
    consentSource: string;
  },
) {
  const address = normalizeAddress(input.address);
  if (!address) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Give one e-mail address, like mari@example.com.",
    });
  }
  const [row] = await db
    .insert(contact)
    .values({
      workspaceId: actor.workspaceId,
      address,
      name: input.name.trim(),
      tags: input.tags,
      consentSource: input.consentSource.trim(),
      consentAt: input.consentSource.trim() ? new Date() : null,
    })
    .onConflictDoNothing()
    .returning({ id: contact.id });
  if (!row) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `${address} is in your contacts already.`,
    });
  }
}

export async function updateContact(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; name: string; tags: string[]; consentSource: string },
) {
  const source = input.consentSource.trim();
  await db
    .update(contact)
    .set({
      name: input.name.trim(),
      tags: input.tags,
      // The first consent stays as the proof. It is only added where there is none.
      ...(source
        ? {
            consentSource: sql`case when ${contact.consentAt} is null then ${source} else ${contact.consentSource} end`,
            consentAt: sql`coalesce(${contact.consentAt}, now())`,
          }
        : {}),
    })
    .where(
      and(eq(contact.id, input.id), eq(contact.workspaceId, actor.workspaceId)),
    );
}

/** Deletes a contact and stops mail on its way to it. A block on the address stays. */
export async function removeContact(db: Db, actor: Actor, id: string) {
  const stopped = await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(contact)
      .where(
        and(eq(contact.id, id), eq(contact.workspaceId, actor.workspaceId)),
      )
      .returning();
    return row
      ? stopMail(tx, actor.workspaceId, row.address, "Contact deleted")
      : [];
  });
  await cancelMail(db, stopped);
}
