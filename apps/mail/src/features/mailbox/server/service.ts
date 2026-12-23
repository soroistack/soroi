import { createHmac, randomBytes, randomInt, randomUUID } from "node:crypto";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { DbOrTx } from "~/platform/db";
import { and, eq, sql } from "drizzle-orm";
import { mailbox } from "~/features/mailbox/server/schema";
import { message } from "~/features/threads/server/schema";
import { env } from "~/platform/env";
import { open, openAs, seal } from "~/platform/sealed";

export interface GoogleAccount {
  email: string;
  name: string | null;
  refreshToken: string;
}

export interface ForwardingRequest {
  /** The Gmail address that wants to forward here. */
  email: string;
  code: string | null;
  link: string | null;
  confirmed: boolean;
}

const NAME_LETTERS = "abcdefghijkmnpqrstuvwxyz23456789";
const NAME_LENGTH = 20;

// 100 random bits. Who knows the address can write to the mailbox past Gmail's spam filter.
const newInboundName = () =>
  Array.from(
    { length: NAME_LENGTH },
    () => NAME_LETTERS[randomInt(NAME_LETTERS.length)],
  ).join("");

export async function findMailbox(
  db: DbOrTx,
  person: { workspaceId: string; userId: string },
) {
  const [row] = await db
    .select()
    .from(mailbox)
    .where(
      and(
        eq(mailbox.workspaceId, person.workspaceId),
        eq(mailbox.userId, person.userId),
      ),
    );
  return row ?? null;
}

/** The person's mailbox in this workspace, made on the first visit. */
export async function ensureMailbox(
  db: DbOrTx,
  person: { workspaceId: string; userId: string },
): Promise<Mailbox> {
  const found = await findMailbox(db, person);
  if (found) return found;
  const id = randomUUID();
  await db
    .insert(mailbox)
    .values({
      id,
      ...person,
      inboundName: newInboundName(),
      lookupKey: seal(
        "mail.mailbox.lookup_key",
        id,
        randomBytes(32).toString("base64"),
      ),
    })
    .onConflictDoNothing();
  return (await findMailbox(db, person))!;
}

export async function mailboxByInboundName(db: DbOrTx, name: string) {
  const [row] = await db
    .select()
    .from(mailbox)
    .where(eq(mailbox.inboundName, name.toLowerCase()));
  return row ?? null;
}

export const inboundAddress = (box: Mailbox) =>
  `${box.inboundName}@${env.MAIL_INBOUND_DOMAIN}`;

export const googleOf = (box: Mailbox) =>
  box.google
    ? openAs<GoogleAccount>("mail.mailbox.google", box.id, box.google)
    : null;

export const forwardingOf = (box: Mailbox) =>
  box.forwarding
    ? openAs<ForwardingRequest>(
        "mail.mailbox.forwarding",
        box.id,
        box.forwarding,
      )
    : null;

/** Turns a value that SQL must look up into a hash only this mailbox can make. */
export function lookupHasher(box: Mailbox) {
  const key = open("mail.mailbox.lookup_key", box.id, box.lookupKey);
  return (kind: "id" | "subject" | "label", value: string) =>
    createHmac("sha256", key)
      .update(`${kind}:${value}`)
      .digest("base64url")
      .slice(0, 27);
}

export type Hasher = ReturnType<typeof lookupHasher>;

export async function setGoogle(
  db: DbOrTx,
  box: Mailbox,
  account: GoogleAccount | null,
) {
  await db
    .update(mailbox)
    .set({
      google: account && seal("mail.mailbox.google", box.id, account),
      googleLostAt: null,
    })
    .where(eq(mailbox.id, box.id));
}

export async function setForwarding(
  db: DbOrTx,
  box: Mailbox,
  request: ForwardingRequest,
) {
  await db
    .update(mailbox)
    .set({ forwarding: seal("mail.mailbox.forwarding", box.id, request) })
    .where(eq(mailbox.id, box.id));
}

export async function usedBytes(db: DbOrTx, box: Mailbox) {
  const [row] = await db
    .select({ used: sql<string>`coalesce(sum(${message.size}), 0)` })
    .from(message)
    .where(eq(message.mailboxId, box.id));
  return Number(row?.used ?? 0);
}

export const quotaBytes = () => env.MAIL_QUOTA_GB * 1024 ** 3;
