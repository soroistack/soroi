import type { EntrySnapshot } from "~/features/activity/entry-changes";
import type { Actor } from "~/features/groups/server/service";
import type { SplitMode, SplitPart } from "~/features/money/split";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { entryTexts } from "~/features/activity/entry-changes";
import { logActivity } from "~/features/activity/server/service";
import { entry, share } from "~/features/entries/server/schema";
import { group, person } from "~/features/groups/server/schema";
import { requireGroup, touchGroup } from "~/features/groups/server/service";
import { balancesOf, settlePlan } from "~/features/money/settle";
import { checkPayers, splitOwed } from "~/features/money/split";

export type EntryInput = {
  groupId: string;
  entryId?: string;
  kind: "expense" | "payment";
  title: string;
  amount: number;
  day: string;
  note?: string;
  payers: { personId: string; paid: number }[];
  split: { mode: SplitMode; parts: SplitPart[] };
};

const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

// The whole group as one page needs it: people, live entries with shares, balances and the plan.
export async function getGroup(db: DbOrTx, actor: Actor, groupId: string) {
  const row = await requireGroup(db, actor, groupId);
  const people = await db
    .select({ id: person.id, name: person.name, userId: person.userId })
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
      createdAt: entry.createdAt,
    })
    .from(entry)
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
  const spent = entries
    .filter((item) => item.kind === "expense")
    .reduce((sum, item) => sum + item.amount, 0);
  return {
    id: row.id,
    name: row.name,
    currency: row.currency,
    updatedAt: row.updatedAt,
    people: people.map((item) => ({
      ...item,
      isYou: item.userId === actor.userId,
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
  const snap: EntrySnapshot = {
    kind: row.kind,
    title: row.title,
    amount: row.amount,
    day: row.day,
    note: row.note,
    splitMode: row.splitMode,
    shares,
  };
  return { row, snap };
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
    const before = input.entryId
      ? ((await snapshotOf(tx, input.entryId))?.snap ?? null)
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
    };
    let entryId = input.entryId;
    if (entryId) {
      const [updated] = await tx
        .update(entry)
        .set(values)
        .where(
          and(
            eq(entry.id, entryId),
            eq(entry.groupId, input.groupId),
            isNull(entry.deletedAt),
          ),
        )
        .returning({ id: entry.id });
      if (!updated)
        throw new TRPCError({ code: "NOT_FOUND", message: "Entry not found." });
      await tx.delete(share).where(eq(share.entryId, entryId));
    } else {
      const [made] = await tx
        .insert(entry)
        .values({ ...values, groupId: input.groupId, createdBy: actor.userId })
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
    return { id: entryId };
  });
}

async function setDeleted(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
  deleted: boolean,
) {
  const [row] = await db
    .select({ groupId: entry.groupId })
    .from(entry)
    .where(
      and(
        eq(entry.id, entryId),
        deleted ? isNull(entry.deletedAt) : isNotNull(entry.deletedAt),
      ),
    );
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Entry not found." });
  await requireGroup(db, actor, row.groupId);
  await db.transaction(async (tx) => {
    await tx
      .update(entry)
      .set({
        deletedAt: deleted ? new Date() : null,
        updatedBy: actor.userId,
        updatedAt: new Date(),
      })
      .where(eq(entry.id, entryId));
    const texts = await textsFor(tx, row.groupId);
    const snap = (await snapshotOf(tx, entryId))!.snap;
    await logActivity(tx, actor, {
      groupId: row.groupId,
      kind: deleted ? "entry_deleted" : "entry_restored",
      entryId,
      text: deleted ? texts.deleted(snap) : texts.restored(snap),
    });
  });
  await touchGroup(db, row.groupId);
}

export function deleteEntry(db: DbOrTx, actor: Actor, entryId: string) {
  return setDeleted(db, actor, entryId, true);
}

export function restoreEntry(db: DbOrTx, actor: Actor, entryId: string) {
  return setDeleted(db, actor, entryId, false);
}
