import { createHmac, randomBytes, randomInt, randomUUID } from "node:crypto";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { draft, draftFile } from "~/features/compose/server/schema";
import { mailImport } from "~/features/imports/server/schema";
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
  email: string;
  code: string | null;
  link: string | null;
  confirmed: boolean;
}

const NAME_LETTERS = "abcdefghijkmnpqrstuvwxyz23456789";
const NAME_LENGTH = 20;
const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const newInboundName = () =>
  Array.from(
    { length: NAME_LENGTH },
    () => NAME_LETTERS[randomInt(NAME_LETTERS.length)],
  ).join("");

export async function ownMailboxes(
  db: DbOrTx,
  user: { id: string; email: string },
) {
  const own = () =>
    db
      .select()
      .from(mailbox)
      .where(eq(mailbox.userId, user.id))
      .orderBy(asc(mailbox.number));
  const found = await own();
  if (found.length > 0) return found;
  await insertMailbox(db, user.id, 1, user.email);
  return own();
}

async function insertMailbox(
  db: DbOrTx,
  userId: string,
  number: number,
  address: string,
) {
  const id = randomUUID();
  await db
    .insert(mailbox)
    .values({
      id,
      userId,
      number,
      address: seal("mail.mailbox.address", id, address.toLowerCase()),
      inboundName: newInboundName(),
      lookupKey: seal(
        "mail.mailbox.lookup_key",
        id,
        randomBytes(32).toString("base64"),
      ),
    })
    .onConflictDoNothing();
}

export const noSuchMailbox = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "You have no e-mail address with this number.",
  });

export async function ownMailbox(
  db: DbOrTx,
  user: { id: string; email: string },
  number: number,
) {
  const box = (await ownMailboxes(db, user)).find(
    (item) => item.number === number,
  );
  if (!box) throw noSuchMailbox();
  return box;
}

export const addressOf = (box: Mailbox) =>
  open("mail.mailbox.address", box.id, box.address);

export async function addMailbox(
  db: Db,
  user: { id: string; email: string },
  address: string,
) {
  const own = await ownMailboxes(db, user);
  if (own.some((box) => addressOf(box) === address.toLowerCase()))
    throw new TRPCError({
      code: "CONFLICT",
      message: "You already have this address here.",
    });
  const number = NUMBERS.find((item) =>
    own.every((box) => box.number !== item),
  );
  if (!number)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "You can have 9 addresses.",
    });
  await insertMailbox(db, user.id, number, address);
  return ownMailbox(db, user, number);
}

export async function removeMailbox(db: Db, box: Mailbox) {
  await db.transaction(async (tx) => {
    const own = await tx
      .select({ id: mailbox.id })
      .from(mailbox)
      .where(eq(mailbox.userId, box.userId))
      .for("update");
    const kept = await Promise.all(
      [message, draft, mailImport].map((table) =>
        tx.$count(table, eq(table.mailboxId, box.id)),
      ),
    );
    if (own.length === 1 || kept.some((count) => count > 0))
      throw new TRPCError({
        code: "CONFLICT",
        message: "Only an address without mail can go, and one must stay.",
      });
    await tx.delete(mailbox).where(eq(mailbox.id, box.id));
  });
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

export const ownAddresses = (box: Mailbox) =>
  new Set(
    [addressOf(box), googleOf(box)?.email, forwardingOf(box)?.email].filter(
      (address) => address !== undefined,
    ),
  );

export function lookupHasher(box: Mailbox) {
  const key = open("mail.mailbox.lookup_key", box.id, box.lookupKey);
  return (kind: "id" | "subject" | "label" | "sender", value: string) =>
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
      ...(account && {
        address: seal("mail.mailbox.address", box.id, account.email),
      }),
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
  const own = eq(mailbox.userId, box.userId);
  const [messages, files, uploads] = await Promise.all([
    db
      .select({ used: sql<string>`coalesce(sum(${message.size}), 0)` })
      .from(message)
      .innerJoin(mailbox, eq(mailbox.id, message.mailboxId))
      .where(own),
    db
      .select({ used: sql<string>`coalesce(sum(${draftFile.size}), 0)` })
      .from(draftFile)
      .innerJoin(draft, eq(draft.id, draftFile.draftId))
      .innerJoin(mailbox, eq(mailbox.id, draft.mailboxId))
      .where(own),
    db
      .select({ used: sql<string>`coalesce(sum(${mailImport.size}), 0)` })
      .from(mailImport)
      .innerJoin(mailbox, eq(mailbox.id, mailImport.mailboxId))
      .where(and(own, eq(mailImport.state, "uploading"))),
  ]);
  return [...messages, ...files, ...uploads].reduce(
    (sum, { used }) => sum + Number(used),
    0,
  );
}

export const quotaBytes = () => env.MAIL_QUOTA_GB * 1024 ** 3;
