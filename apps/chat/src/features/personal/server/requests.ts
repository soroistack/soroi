import { randomBytes } from "node:crypto";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { readExtraEmails } from "@soroi/suite/extra-emails";
import { TRPCError } from "@trpc/server";
import { and, count, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { ensureDirect } from "~/features/channels/server/service";
import { authUser } from "~/features/members/server/auth-tables";
import { personalPeople } from "~/features/members/server/members";
import { block, isBlocked } from "~/features/personal/server/blocks";
import {
  personalLink,
  personalRequest,
} from "~/features/personal/server/schema";
import { pool } from "~/platform/db";

export const MAX_REQUESTS_A_DAY = 20;
const LINK_DAYS = 7;

/** The signed-in account behind an actor. */
export type Account = { email: string; emailVerified: boolean };

export type Answer = "accept" | "decline" | "block";

const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

const waiting = and(
  isNull(personalRequest.acceptedAt),
  isNull(personalRequest.withdrawnAt),
);

// A request belongs to whoever proved the address. An unconfirmed one gets nothing.
async function confirmedEmails(actor: Actor, account: Account) {
  if (!account.emailVerified) return [];
  return [
    account.email.toLowerCase(),
    ...(await readExtraEmails(pool, actor.userId)),
  ];
}

/**
 * Asks the person behind an e-mail address to chat. It saves the address as typed and looks nobody up,
 * so the answer and its time are the same with and without an account. The one exception is an address
 * whose owner accepted this person before: then their chat opens.
 */
export async function requestChat(
  db: Db,
  actor: Actor,
  account: Account,
  input: string,
): Promise<{ channelId: string | null }> {
  const email = input.trim().toLowerCase();
  if (!account.emailVerified)
    throw badRequest("Confirm your own e-mail address in Soroi Account first.");
  if ((await confirmedEmails(actor, account)).includes(email))
    throw badRequest("That is your own e-mail address.");
  return db.transaction(async (tx) => {
    // One request at a time per person, so parallel ones cannot pass the limit.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`chat.personal_request:${actor.userId}`}, 0))`,
    );
    const mine = eq(personalRequest.fromUserId, actor.userId);
    const [known] = await tx
      .select()
      .from(personalRequest)
      .where(and(mine, eq(personalRequest.email, email)));
    if (known?.channelId) return { channelId: known.channelId };
    if (known) {
      await tx
        .update(personalRequest)
        .set({ withdrawnAt: null })
        .where(eq(personalRequest.id, known.id));
      return { channelId: null };
    }
    const [today] = await tx
      .select({ count: count() })
      .from(personalRequest)
      .where(
        and(mine, gt(personalRequest.createdAt, sql`now() - interval '1 day'`)),
      );
    if (today!.count >= MAX_REQUESTS_A_DAY)
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: `You can ask ${MAX_REQUESTS_A_DAY} people a day. Try again tomorrow.`,
      });
    await tx
      .insert(personalRequest)
      .values({ fromUserId: actor.userId, email });
    return { channelId: null };
  });
}

/** What the person asked and got no yes to. A declined request looks like one without an answer. */
export async function sentRequests(db: DbOrTx, actor: Actor) {
  return db
    .select({
      id: personalRequest.id,
      email: personalRequest.email,
      createdAt: personalRequest.createdAt,
    })
    .from(personalRequest)
    .where(and(eq(personalRequest.fromUserId, actor.userId), waiting))
    .orderBy(desc(personalRequest.createdAt));
}

export async function withdrawRequest(db: DbOrTx, actor: Actor, id: string) {
  await db
    .update(personalRequest)
    .set({ withdrawnAt: new Date() })
    .where(
      and(
        eq(personalRequest.id, id),
        eq(personalRequest.fromUserId, actor.userId),
        waiting,
      ),
    );
}

async function requestsTo(
  db: DbOrTx,
  actor: Actor,
  emails: string[],
  id?: string,
) {
  if (!emails.length) return [];
  const rows = await db
    .select({
      id: personalRequest.id,
      fromUserId: personalRequest.fromUserId,
      createdAt: personalRequest.createdAt,
      // The sender showed the address by asking, so the person can tell who it is.
      email: authUser.email,
    })
    .from(personalRequest)
    .innerJoin(authUser, eq(authUser.id, personalRequest.fromUserId))
    .where(
      and(
        inArray(personalRequest.email, emails),
        id ? eq(personalRequest.id, id) : undefined,
        waiting,
        isNull(personalRequest.declinedAt),
      ),
    )
    .orderBy(desc(personalRequest.createdAt));
  const open = [];
  for (const row of rows)
    if (!(await isBlocked(db, actor.userId, row.fromUserId))) open.push(row);
  return open;
}

/** Who wants to chat with the person: requests to any of their confirmed e-mail addresses. */
export async function receivedRequests(
  db: DbOrTx,
  actor: Actor,
  account: Account,
) {
  const emails = await confirmedEmails(actor, account);
  const rows = await requestsTo(db, actor, emails);
  const people = await personalPeople(
    db,
    rows.map((row) => row.fromUserId),
  );
  return rows.map(({ fromUserId, ...row }) => ({
    ...row,
    from: people.find((person) => person.userId === fromUserId)!,
  }));
}

export async function answerRequest(
  db: Db,
  actor: Actor,
  account: Account,
  input: { id: string; answer: Answer },
): Promise<{ channelId: string | null; from: string }> {
  // Before the transaction: this read takes a connection of its own, and transactions that wait for
  // a second connection can use up the pool and stop the app.
  const emails = await confirmedEmails(actor, account);
  return db.transaction(async (tx) => {
    const [row] = await requestsTo(tx, actor, emails, input.id);
    if (!row)
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "This request is not open any more.",
      });
    const own = eq(personalRequest.id, row.id);
    if (input.answer !== "accept") {
      await tx
        .update(personalRequest)
        .set({ declinedAt: new Date() })
        .where(own);
      if (input.answer === "block") await block(tx, actor, row.fromUserId);
      return { channelId: null, from: row.fromUserId };
    }
    const chat = await ensureDirect(tx, actor, row.fromUserId);
    await tx
      .update(personalRequest)
      .set({ acceptedAt: new Date(), channelId: chat.id })
      .where(own);
    // The two may have asked each other.
    await tx
      .update(personalRequest)
      .set({ acceptedAt: new Date(), channelId: chat.id })
      .where(
        and(
          eq(personalRequest.fromUserId, actor.userId),
          eq(personalRequest.email, row.email),
          waiting,
        ),
      );
    return { channelId: chat.id, from: row.fromUserId };
  });
}

/** Who has this confirmed address. Only for the live event after the answer went out. */
export async function ownerOfEmail(db: DbOrTx, email: string) {
  const [row] = await db
    .select({ id: authUser.id })
    .from(authUser)
    .where(eq(authUser.email, email.trim().toLowerCase()));
  return row?.id ?? null;
}

const working = gt(personalLink.expiresAt, sql`now()`);

export async function myLink(db: DbOrTx, actor: Actor) {
  const [row] = await db
    .select({ code: personalLink.code, expiresAt: personalLink.expiresAt })
    .from(personalLink)
    .where(and(eq(personalLink.userId, actor.userId), working));
  return row ?? null;
}

/** Makes the person's invite link. The one from before stops working. */
export async function makeLink(db: DbOrTx, actor: Actor) {
  const values = {
    code: randomBytes(24).toString("base64url"),
    expiresAt: new Date(Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000),
  };
  await db
    .insert(personalLink)
    .values({ userId: actor.userId, ...values })
    .onConflictDoUpdate({ target: personalLink.userId, set: values });
  return values;
}

export async function removeLink(db: DbOrTx, actor: Actor) {
  await db.delete(personalLink).where(eq(personalLink.userId, actor.userId));
}

async function linkOwner(db: DbOrTx, actor: Actor, code: string) {
  const [row] = await db
    .select({ userId: personalLink.userId })
    .from(personalLink)
    // The link of a deleted account does not work.
    .innerJoin(authUser, eq(authUser.id, personalLink.userId))
    .where(and(eq(personalLink.code, code), working));
  // A blocked person gets the same answer as for a link that ran out.
  if (!row || (await isBlocked(db, actor.userId, row.userId)))
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This link does not work any more. Ask for a new one.",
    });
  return row.userId;
}

/** Who invites with this link. Null for the person's own link. */
export async function readLink(db: DbOrTx, actor: Actor, code: string) {
  const owner = await linkOwner(db, actor, code);
  if (owner === actor.userId) return null;
  const [person] = await personalPeople(db, [owner]);
  return person ?? null;
}

export async function acceptLink(db: Db, actor: Actor, code: string) {
  return db.transaction(async (tx) => {
    const owner = await linkOwner(tx, actor, code);
    if (owner === actor.userId) throw badRequest("That is your own link.");
    const chat = await ensureDirect(tx, actor, owner);
    return { channelId: chat.id, from: owner };
  });
}
