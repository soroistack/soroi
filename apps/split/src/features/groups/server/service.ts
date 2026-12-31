import type { AnyColumn } from "drizzle-orm";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { logActivity } from "~/features/activity/server/service";
import { entry, share } from "~/features/entries/server/schema";
import { group, person } from "~/features/groups/server/schema";
import { authUser } from "~/features/members/server/auth-tables";
import { displayName, knowsPerson } from "~/features/members/server/members";

// via is the agent's client name when the change comes over MCP.
// clientId is the device that pushed the change over sync.
export type Actor = {
  userId: string;
  via?: string;
  clientId?: string;
};

// id is set by apps that make their own ids, so a queued change can name a row made offline.
export type PersonInput = {
  id?: string;
  name: string;
  userId?: string | null;
  email?: string | null;
};

export const MAX_PEOPLE = 50;

const notFound = (what: string) =>
  new TRPCError({ code: "NOT_FOUND", message: `${what} not found.` });
const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

// A person sees and changes a group only while they are linked to a person in it.
export function inYourGroups(column: AnyColumn, actor: Actor) {
  return sql`${column} in (select ${person.groupId} from ${person} where ${person.userId} = ${actor.userId})`;
}

export async function requireGroup(db: DbOrTx, actor: Actor, groupId: string) {
  const [row] = await db
    .select()
    .from(group)
    .where(and(eq(group.id, groupId), inYourGroups(group.id, actor)));
  if (!row) throw notFound("Group");
  return row;
}

export async function requirePerson(
  db: DbOrTx,
  actor: Actor,
  personId: string,
) {
  const [row] = await db
    .select({ person })
    .from(person)
    .where(and(eq(person.id, personId), inYourGroups(person.groupId, actor)));
  if (!row) throw notFound("Person");
  return row.person;
}

export async function touchGroup(db: DbOrTx, groupId: string) {
  await db
    .update(group)
    .set({ updatedAt: new Date() })
    .where(eq(group.id, groupId));
}

// A linked account must be someone the actor knows, or one found by its e-mail, and only once per group.
async function checkUser(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  userId: string,
  options: { exceptPersonId?: string; byEmail?: boolean } = {},
) {
  if (
    !options.byEmail &&
    userId !== actor.userId &&
    !(await knowsPerson(db, actor.userId, userId))
  )
    throw badRequest("Add that person by e-mail.");
  const [taken] = await db
    .select({ id: person.id })
    .from(person)
    .where(and(eq(person.groupId, groupId), eq(person.userId, userId)));
  if (taken && taken.id !== options.exceptPersonId)
    throw badRequest("That member is already in the group.");
}

export async function memberName(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ name: authUser.name, email: authUser.email })
    .from(authUser)
    .where(eq(authUser.id, userId));
  return row
    ? displayName({ name: row.name ?? "", email: row.email })
    : "a member";
}

async function checkFreePersonId(db: DbOrTx, id?: string) {
  if (!id) return;
  const [taken] = await db
    .select({ id: person.id })
    .from(person)
    .where(eq(person.id, id));
  if (taken) throw badRequest("That id is taken.");
}

function cleanName(name: string) {
  const value = name.trim().replace(/\s+/g, " ");
  if (!value) throw badRequest("Give the person a name.");
  return value.slice(0, 80);
}

// Every group the viewer is in, with their own balance.
export async function listGroups(db: DbOrTx, actor: Actor) {
  const groups = await db
    .select({
      id: group.id,
      name: group.name,
      currency: group.currency,
      updatedAt: group.updatedAt,
    })
    .from(group)
    .where(inYourGroups(group.id, actor))
    .orderBy(desc(group.updatedAt));
  if (!groups.length) return [];
  const ids = groups.map((row) => row.id);
  const people = await db
    .select({
      groupId: person.groupId,
      name: person.name,
      userId: person.userId,
    })
    .from(person)
    .where(inArray(person.groupId, ids))
    .orderBy(asc(person.position));
  const mine = await db
    .select({
      groupId: person.groupId,
      net: sql<string>`coalesce(sum(${share.paid} - ${share.owed}), 0)`,
    })
    .from(person)
    .leftJoin(share, eq(share.personId, person.id))
    .leftJoin(entry, eq(entry.id, share.entryId))
    .where(
      and(
        inArray(person.groupId, ids),
        eq(person.userId, actor.userId),
        sql`(${entry.id} is null or ${entry.deletedAt} is null)`,
      ),
    )
    .groupBy(person.groupId);
  const last = await db
    .select({ groupId: entry.groupId, day: max(entry.day) })
    .from(entry)
    .where(and(inArray(entry.groupId, ids), isNull(entry.deletedAt)))
    .groupBy(entry.groupId);
  const netOf = new Map(mine.map((row) => [row.groupId, Number(row.net)]));
  const lastOf = new Map(last.map((row) => [row.groupId, row.day]));
  return groups.map((row) => ({
    ...row,
    people: people
      .filter((item) => item.groupId === row.id)
      .map((item) => ({
        name: item.name,
        isYou: item.userId === actor.userId,
      })),
    // Null only for a group the viewer just left.
    myNet: netOf.has(row.id) ? netOf.get(row.id)! : null,
    lastDay: lastOf.get(row.id) ?? null,
  }));
}

export async function createGroup(
  db: DbOrTx,
  actor: Actor,
  input: { id?: string; name: string; currency: string; people: PersonInput[] },
) {
  const name = input.name.trim() || "New group";
  if (input.people.length > MAX_PEOPLE)
    throw badRequest(`A group has at most ${MAX_PEOPLE} people.`);
  if (input.id) {
    const [earlier] = await db
      .select({ id: group.id })
      .from(group)
      .where(eq(group.id, input.id));
    if (earlier) {
      await requireGroup(db, actor, earlier.id);
      return earlier;
    }
  }
  for (const item of input.people) await checkFreePersonId(db, item.id);
  return db.transaction(async (tx) => {
    const [made] = await tx
      .insert(group)
      .values({
        id: input.id,
        name: name.slice(0, 120),
        currency: input.currency,
        createdBy: actor.userId,
      })
      .returning({ id: group.id });
    const seen = new Set<string>();
    const names: string[] = [];
    // The maker is always in the group, or it would vanish for them at once.
    const people = input.people.some((item) => item.userId === actor.userId)
      ? input.people
      : [
          { name: await memberName(tx, actor.userId), userId: actor.userId },
          ...input.people,
        ];
    if (people.length > MAX_PEOPLE)
      throw badRequest(`A group has at most ${MAX_PEOPLE} people.`);
    for (const [position, item] of people.entries()) {
      if (item.userId) {
        if (seen.has(item.userId))
          throw badRequest("A member is in the list twice.");
        seen.add(item.userId);
        if (
          item.userId !== actor.userId &&
          !(await knowsPerson(tx, actor.userId, item.userId))
        )
          throw badRequest("Add that person by e-mail.");
      }
      names.push(cleanName(item.name));
      await tx.insert(person).values({
        id: item.id,
        groupId: made!.id,
        name: names.at(-1)!,
        userId: item.userId ?? null,
        position,
      });
    }
    await logActivity(tx, actor, {
      groupId: made!.id,
      kind: "group_created",
      text: names.length
        ? `created the group with ${names.join(", ")}`
        : "created the group",
    });
    return made!;
  });
}

export async function updateGroup(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  input: { name?: string; currency?: string },
) {
  const current = await requireGroup(db, actor, groupId);
  if (input.currency && input.currency !== current.currency) {
    const [used] = await db
      .select({ id: entry.id })
      .from(entry)
      .where(eq(entry.groupId, groupId))
      .limit(1);
    if (used)
      throw badRequest(
        "The currency can change only while the group has no expenses.",
      );
  }
  const name = input.name?.trim().slice(0, 120) || current.name;
  const currency = input.currency ?? current.currency;
  await db.transaction(async (tx) => {
    await tx
      .update(group)
      .set({ name, currency, updatedAt: new Date() })
      .where(eq(group.id, groupId));
    if (name !== current.name)
      await logActivity(tx, actor, {
        groupId,
        kind: "group_renamed",
        text: `renamed the group from "${current.name}" to "${name}"`,
      });
    if (currency !== current.currency)
      await logActivity(tx, actor, {
        groupId,
        kind: "currency_changed",
        text: `changed the currency from ${current.currency} to ${currency}`,
      });
  });
}

export async function deleteGroup(db: DbOrTx, actor: Actor, groupId: string) {
  await requireGroup(db, actor, groupId);
  await db.transaction(async (tx) => {
    // Shares hold the people with "restrict", so they go first.
    await tx
      .delete(share)
      .where(
        inArray(
          share.entryId,
          tx
            .select({ id: entry.id })
            .from(entry)
            .where(eq(entry.groupId, groupId)),
        ),
      );
    await tx.delete(group).where(eq(group.id, groupId));
  });
}

// The person count and the last position, for adding one more.
export async function checkRoom(db: DbOrTx, groupId: string) {
  const [count] = await db
    .select({ n: sql<number>`count(*)::int`, last: max(person.position) })
    .from(person)
    .where(eq(person.groupId, groupId));
  if ((count?.n ?? 0) >= MAX_PEOPLE)
    throw badRequest(`A group has at most ${MAX_PEOPLE} people.`);
  return { last: count?.last ?? -1 };
}

export async function addPerson(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  input: PersonInput,
  options: { byEmail?: boolean } = {},
) {
  await requireGroup(db, actor, groupId);
  if (input.id) {
    const [earlier] = await db
      .select({ id: person.id })
      .from(person)
      .where(and(eq(person.id, input.id), eq(person.groupId, groupId)));
    if (earlier) return earlier;
  }
  const count = await checkRoom(db, groupId);
  if (input.userId) await checkUser(db, actor, groupId, input.userId, options);
  await checkFreePersonId(db, input.id);
  const name = cleanName(input.name);
  const made = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(person)
      .values({
        id: input.id,
        groupId,
        name,
        userId: input.userId ?? null,
        email: input.userId ? null : (input.email ?? null),
        position: count.last + 1,
      })
      .returning({ id: person.id });
    await logActivity(tx, actor, {
      groupId,
      kind: "person_added",
      text: input.userId
        ? `added ${name} (${await memberName(tx, input.userId)})`
        : input.email
          ? `invited ${name} (${input.email})`
          : `added ${name} as a guest`,
    });
    return row!;
  });
  await touchGroup(db, groupId);
  return made;
}

export async function updatePerson(
  db: DbOrTx,
  actor: Actor,
  personId: string,
  input: { name?: string; userId?: string | null },
) {
  const current = await requirePerson(db, actor, personId);
  if (input.userId)
    await checkUser(db, actor, current.groupId, input.userId, {
      exceptPersonId: personId,
    });
  const name = input.name === undefined ? current.name : cleanName(input.name);
  const userId = input.userId === undefined ? current.userId : input.userId;
  const changes: string[] = [];
  if (name !== current.name) changes.push(`renamed ${current.name} to ${name}`);
  if (userId !== current.userId)
    changes.push(
      userId
        ? `linked ${name} to ${await memberName(db, userId)}`
        : `made ${name} a guest`,
    );
  if (!changes.length) return;
  await db.transaction(async (tx) => {
    await tx
      .update(person)
      .set(userId ? { name, userId, email: null } : { name, userId })
      .where(eq(person.id, personId));
    await logActivity(tx, actor, {
      groupId: current.groupId,
      kind: "person_changed",
      text: changes.join(", "),
    });
  });
  await touchGroup(db, current.groupId);
}

// Only a person with no entries can go, so no balance disappears with them.
export async function removePerson(db: DbOrTx, actor: Actor, personId: string) {
  const current = await requirePerson(db, actor, personId);
  const used = await db
    .select({ entryId: share.entryId, deletedAt: entry.deletedAt })
    .from(share)
    .innerJoin(entry, eq(entry.id, share.entryId))
    .where(eq(share.personId, personId));
  if (used.some((row) => row.deletedAt === null))
    throw badRequest(
      `${current.name} is in expenses of this group. Delete those first, or keep ${current.name}.`,
    );
  await db.transaction(async (tx) => {
    // Deleted entries with this person can no longer come back, so they go for good.
    const gone = used.map((row) => row.entryId);
    if (gone.length) {
      await tx.delete(share).where(inArray(share.entryId, gone));
      await tx.delete(entry).where(inArray(entry.id, gone));
    }
    await tx.delete(person).where(eq(person.id, personId));
    await logActivity(tx, actor, {
      groupId: current.groupId,
      kind: "person_removed",
      text: `removed ${current.name}`,
    });
  });
  await touchGroup(db, current.groupId);
}
