import type { EntrySnapshot } from "~/features/activity/entry-changes";
import type { Actor } from "~/features/groups/server/service";
import type { SplitMode, SplitPart } from "~/features/money/split";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { entryTexts } from "~/features/activity/entry-changes";
import { logActivity } from "~/features/activity/server/service";
import { readPhoto } from "~/features/entries/server/receipts";
import { entry, receipt, share } from "~/features/entries/server/schema";
import { group, person } from "~/features/groups/server/schema";
import {
  memberName,
  requireGroup,
  touchGroup,
} from "~/features/groups/server/service";
import { balancesOf, settlePlan } from "~/features/money/settle";
import { checkPayers, splitOwed } from "~/features/money/split";
import { payLabels } from "~/features/payments/server/service";
import { removed } from "~/features/sync/server/schema";

// entryId edits that entry. id makes a new entry with an id the app chose; saving that id again edits it.
// baseRevision is the revision the edit started from; without it the edit always wins.
export type EntryInput = {
  groupId: string;
  entryId?: string;
  id?: string;
  baseRevision?: number;
  kind: "expense" | "payment";
  title: string;
  amount: number;
  day: string;
  note?: string;
  payers: { personId: string; paid: number }[];
  split: { mode: SplitMode; parts: SplitPart[] };
  // The receipt photo as a data URI. null removes it, undefined keeps the saved one.
  receipt?: string | null;
};

const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

// The whole group as one page needs it: people, live entries with shares, balances and the plan.
export async function getGroup(db: DbOrTx, actor: Actor, groupId: string) {
  const row = await requireGroup(db, actor, groupId);
  const people = await db
    .select({
      id: person.id,
      name: person.name,
      userId: person.userId,
      email: person.email,
    })
    .from(person)
    .where(eq(person.groupId, groupId))
    .orderBy(asc(person.position));
  const entries = await db
    .select({
      id: entry.id,
      kind: entry.kind,
      title: entry.title,
      amount: entry.amount,
      day: entry.day,
      splitMode: entry.splitMode,
      note: entry.note,
      revision: entry.revision,
      createdAt: entry.createdAt,
      confirmedAt: entry.confirmedAt,
      receiptId: receipt.id,
    })
    .from(entry)
    .leftJoin(receipt, eq(receipt.entryId, entry.id))
    .where(and(eq(entry.groupId, groupId), isNull(entry.deletedAt)))
    .orderBy(desc(entry.day), desc(entry.createdAt));
  const shares = entries.length
    ? await db
        .select({
          entryId: share.entryId,
          personId: share.personId,
          paid: share.paid,
          owed: share.owed,
          weight: share.weight,
        })
        .from(share)
        .where(
          inArray(
            share.entryId,
            entries.map((item) => item.id),
          ),
        )
    : [];
  const order = new Map(people.map((item, i) => [item.id, i]));
  const sharesOf = new Map<string, typeof shares>();
  for (const item of shares) {
    const list = sharesOf.get(item.entryId) ?? [];
    list.push(item);
    sharesOf.set(item.entryId, list);
  }
  const balances = balancesOf(
    people.map((item) => item.id),
    shares,
  );
  const pay = await payLabels(
    db,
    actor,
    groupId,
    people.flatMap((item) => (item.userId ? [item.userId] : [])),
  );
  const spent = entries
    .filter((item) => item.kind === "expense")
    .reduce((sum, item) => sum + item.amount, 0);
  return {
    id: row.id,
    name: row.name,
    currency: row.currency,
    updatedAt: row.updatedAt,
    // payTo lists the person's methods as lists may show them: IBANs masked. Empty means no details yet.
    people: people.map((item) => ({
      ...item,
      isYou: item.userId === actor.userId,
      payTo: (item.userId && pay.labels.get(item.userId)) || [],
      requested: item.userId ? pay.requested.has(item.userId) : false,
    })),
    entries: entries.map((item) => ({
      ...item,
      shares: (sharesOf.get(item.id) ?? []).sort(
        (a, b) => order.get(a.personId)! - order.get(b.personId)!,
      ),
    })),
    balances,
    plan: settlePlan(balances),
    spent,
  };
}

export type GroupData = Awaited<ReturnType<typeof getGroup>>;
export type EntryData = GroupData["entries"][number];

// What the activity log needs to describe an entry: the entry as it is now and the group's names.
async function snapshotOf(db: DbOrTx, entryId: string) {
  const [row] = await db.select().from(entry).where(eq(entry.id, entryId));
  if (!row) return null;
  const shares = await db
    .select({ personId: share.personId, paid: share.paid, owed: share.owed })
    .from(share)
    .where(eq(share.entryId, entryId));
  const [photo] = await db
    .select({ id: receipt.id })
    .from(receipt)
    .where(eq(receipt.entryId, entryId));
  const snap: EntrySnapshot = {
    kind: row.kind,
    title: row.title,
    amount: row.amount,
    day: row.day,
    note: row.note,
    splitMode: row.splitMode,
    shares,
    receiptId: photo?.id ?? null,
  };
  return { row, snap };
}

type EntryState = {
  kind: "expense" | "payment";
  revision: number;
  clientId: string | null;
  updatedBy: string;
  deletedAt: Date | null;
};

// An edit started from an older revision loses when someone else changed the entry since.
// Edits queued on the same device never conflict with each other.
async function checkRevision(
  db: DbOrTx,
  actor: Actor,
  current: EntryState,
  baseRevision: number | undefined,
) {
  const what = current.kind === "payment" ? "payment" : "expense";
  if (
    baseRevision === undefined ||
    current.revision === baseRevision ||
    (actor.clientId !== undefined && current.clientId === actor.clientId)
  )
    return;
  const done = current.deletedAt ? "deleted" : "changed";
  const message =
    current.updatedBy === actor.userId
      ? `You ${done} this ${what} on another device after you opened it.`
      : `${await memberName(db, current.updatedBy)} ${done} this ${what} after you opened it.`;
  throw new TRPCError({ code: "CONFLICT", message });
}

async function lockEntry(db: DbOrTx, entryId: string, groupId?: string) {
  const [row] = await db
    .select({
      groupId: entry.groupId,
      kind: entry.kind,
      revision: entry.revision,
      clientId: entry.clientId,
      updatedBy: entry.updatedBy,
      deletedAt: entry.deletedAt,
    })
    .from(entry)
    .where(
      groupId
        ? and(eq(entry.id, entryId), eq(entry.groupId, groupId))
        : eq(entry.id, entryId),
    )
    .for("update");
  return row ?? null;
}

const entryNotFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Entry not found." });

// The entry an app made with this id earlier, for a save sent again after a lost answer.
async function madeEarlier(db: DbOrTx, id: string) {
  const [found] = await db
    .select({ id: entry.id })
    .from(entry)
    .where(eq(entry.id, id));
  if (found) return found.id;
  const [gone] = await db
    .select({ id: removed.id })
    .from(removed)
    .where(and(eq(removed.kind, "entry"), eq(removed.id, id)));
  if (gone)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This entry was removed for good.",
    });
  return undefined;
}

async function textsFor(db: DbOrTx, groupId: string) {
  const [people, [found]] = await Promise.all([
    db
      .select({ id: person.id, name: person.name })
      .from(person)
      .where(eq(person.groupId, groupId))
      .orderBy(asc(person.position)),
    db
      .select({ currency: group.currency })
      .from(group)
      .where(eq(group.id, groupId)),
  ]);
  return entryTexts(
    new Map(people.map((item) => [item.id, item.name])),
    found?.currency ?? "EUR",
  );
}

// Validates the payers and the split, then writes the entry and its shares in one go.
export async function saveEntry(db: DbOrTx, actor: Actor, input: EntryInput) {
  await requireGroup(db, actor, input.groupId);
  const title = input.title.trim().slice(0, 200);
  if (!title && input.kind === "expense")
    throw badRequest("Say what the expense was for.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day))
    throw badRequest("Give a date like 2026-12-04.");

  const payerError = checkPayers(input.amount, input.payers);
  if (payerError) throw badRequest(payerError);
  const split = splitOwed(input.amount, input.split.mode, input.split.parts);
  if (!split.ok) throw badRequest(split.error);
  if (input.kind === "payment") {
    const [from] = input.payers;
    const [to] = input.split.parts;
    if (
      input.payers.length !== 1 ||
      input.split.parts.length !== 1 ||
      from!.personId === to!.personId
    )
      throw badRequest("A payment goes from one person to another.");
  }

  const photo = input.receipt ? readPhoto(input.receipt) : null;

  const ids = new Set([
    ...input.payers.map((p) => p.personId),
    ...input.split.parts.map((p) => p.personId),
  ]);
  const known = await db
    .select({ id: person.id })
    .from(person)
    .where(
      and(eq(person.groupId, input.groupId), inArray(person.id, [...ids])),
    );
  if (known.length !== ids.size)
    throw badRequest("Someone in the entry is not in this group.");

  const rows = new Map<
    string,
    { paid: number; owed: number; weight: number | null }
  >();
  for (const id of ids) rows.set(id, { paid: 0, owed: 0, weight: null });
  for (const payer of input.payers) rows.get(payer.personId)!.paid = payer.paid;
  for (const [i, item] of split.owed.entries()) {
    const value = input.split.parts[i]!.value;
    const row = rows.get(item.personId)!;
    row.owed = item.owed;
    row.weight =
      input.split.mode === "percent" || input.split.mode === "shares"
        ? value
        : input.split.mode === "equal"
          ? 1
          : null;
  }

  return db.transaction(async (tx) => {
    let entryId =
      input.entryId ?? (input.id && (await madeEarlier(tx, input.id)));
    if (entryId) {
      const current = await lockEntry(tx, entryId, input.groupId);
      if (!current) throw entryNotFound();
      await checkRevision(tx, actor, current, input.baseRevision);
      if (current.deletedAt) throw entryNotFound();
    }
    const before = entryId
      ? ((await snapshotOf(tx, entryId))?.snap ?? null)
      : null;
    const values = {
      kind: input.kind,
      title: title || "Payment",
      amount: input.amount,
      day: input.day,
      splitMode:
        input.kind === "payment" ? ("exact" as const) : input.split.mode,
      note: (input.note ?? "").trim().slice(0, 2000),
      updatedBy: actor.userId,
      updatedAt: new Date(),
      clientId: actor.clientId ?? null,
    };
    let revision = 1;
    if (entryId) {
      // A confirmed payment stays confirmed only while its amount and people stay.
      const moved =
        before !== null &&
        (before.amount !== input.amount ||
          !sameShares(before.shares, [...rows]));
      const [updated] = await tx
        .update(entry)
        .set({
          ...values,
          revision: sql`${entry.revision} + 1`,
          ...(moved ? { confirmedAt: null, confirmedBy: null } : {}),
        })
        .where(eq(entry.id, entryId))
        .returning({ revision: entry.revision });
      revision = updated!.revision;
      await tx.delete(share).where(eq(share.entryId, entryId));
    } else {
      const [made] = await tx
        .insert(entry)
        .values({
          ...values,
          id: input.id,
          groupId: input.groupId,
          createdBy: actor.userId,
        })
        .returning({ id: entry.id });
      entryId = made!.id;
    }
    await tx.insert(share).values(
      [...rows].map(([personId, row]) => ({
        entryId: entryId!,
        personId,
        ...row,
      })),
    );
    if (input.receipt !== undefined)
      await tx.delete(receipt).where(eq(receipt.entryId, entryId));
    if (photo)
      await tx
        .insert(receipt)
        .values({ ...photo, entryId, createdBy: actor.userId });
    const texts = await textsFor(tx, input.groupId);
    const after = (await snapshotOf(tx, entryId))!.snap;
    if (!before) {
      await logActivity(tx, actor, {
        groupId: input.groupId,
        kind: "entry_added",
        entryId,
        text: texts.added(after),
      });
    } else {
      const changes = texts.changes(before, after);
      if (changes.length)
        await logActivity(tx, actor, {
          groupId: input.groupId,
          kind: "entry_edited",
          entryId,
          text: texts.edited(after),
          changes,
        });
    }
    await touchGroup(tx, input.groupId);
    return { id: entryId, revision };
  });
}

function sameShares(
  before: { personId: string; paid: number; owed: number }[],
  after: [string, { paid: number; owed: number }][],
) {
  const key = (id: string, paid: number, owed: number) =>
    `${id}:${paid}:${owed}`;
  const old = new Set(
    before.map((row) => key(row.personId, row.paid, row.owed)),
  );
  return (
    old.size === after.length &&
    after.every(([id, row]) => old.has(key(id, row.paid, row.owed)))
  );
}

// The receiver of a payment says the money arrived. Confirming twice changes nothing.
export async function confirmPayment(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
) {
  const [found] = await db
    .select({ groupId: entry.groupId })
    .from(entry)
    .where(eq(entry.id, entryId));
  if (!found) throw entryNotFound();
  await requireGroup(db, actor, found.groupId);
  const done = await db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        kind: entry.kind,
        amount: entry.amount,
        deletedAt: entry.deletedAt,
        confirmedAt: entry.confirmedAt,
      })
      .from(entry)
      .where(eq(entry.id, entryId))
      .for("update");
    if (!row || row.deletedAt || row.kind !== "payment") throw entryNotFound();
    const [receiver] = await tx
      .select({ userId: person.userId })
      .from(share)
      .innerJoin(person, eq(person.id, share.personId))
      .where(and(eq(share.entryId, entryId), sql`${share.owed} > 0`));
    if (receiver?.userId !== actor.userId)
      throw badRequest("Only the person who got the money can confirm it.");
    if (row.confirmedAt) return false;
    await tx
      .update(entry)
      .set({ confirmedAt: new Date(), confirmedBy: actor.userId })
      .where(eq(entry.id, entryId));
    const texts = await textsFor(tx, found.groupId);
    const snap = (await snapshotOf(tx, entryId))!.snap;
    await logActivity(tx, actor, {
      groupId: found.groupId,
      kind: "payment_confirmed",
      entryId,
      text: texts.confirmed(snap),
    });
    return true;
  });
  if (done) await touchGroup(db, found.groupId);
}

// Deleting a deleted entry, or restoring a live one, changes nothing, so two devices can do it at once.
async function setDeleted(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
  deleted: boolean,
  baseRevision?: number,
) {
  const [found] = await db
    .select({ groupId: entry.groupId })
    .from(entry)
    .where(eq(entry.id, entryId));
  if (!found) throw entryNotFound();
  await requireGroup(db, actor, found.groupId);
  const done = await db.transaction(async (tx) => {
    const current = (await lockEntry(tx, entryId))!;
    if ((current.deletedAt !== null) === deleted) return false;
    await checkRevision(tx, actor, current, baseRevision);
    await tx
      .update(entry)
      .set({
        deletedAt: deleted ? new Date() : null,
        updatedBy: actor.userId,
        updatedAt: new Date(),
        clientId: actor.clientId ?? null,
        revision: sql`${entry.revision} + 1`,
      })
      .where(eq(entry.id, entryId));
    const texts = await textsFor(tx, found.groupId);
    const snap = (await snapshotOf(tx, entryId))!.snap;
    await logActivity(tx, actor, {
      groupId: found.groupId,
      kind: deleted ? "entry_deleted" : "entry_restored",
      entryId,
      text: deleted ? texts.deleted(snap) : texts.restored(snap),
    });
    return true;
  });
  if (done) await touchGroup(db, found.groupId);
}

export function deleteEntry(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
  baseRevision?: number,
) {
  return setDeleted(db, actor, entryId, true, baseRevision);
}

export function restoreEntry(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
  baseRevision?: number,
) {
  return setDeleted(db, actor, entryId, false, baseRevision);
}
