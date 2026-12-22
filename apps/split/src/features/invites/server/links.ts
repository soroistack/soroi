import { createHash, randomBytes } from "node:crypto";
import type { Actor } from "~/features/groups/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { logActivity } from "~/features/activity/server/service";
import { group, person } from "~/features/groups/server/schema";
import {
  memberName,
  requirePerson,
  touchGroup,
} from "~/features/groups/server/service";
import { inviteLink } from "~/features/invites/server/schema";
import { env } from "~/platform/env";

const LINK_DAYS = 7;

const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });
const hashOf = (token: string) =>
  createHash("sha256").update(token).digest("hex");

// A new link leaves earlier ones working, so a link sent before still opens.
export async function makeInviteLink(
  db: DbOrTx,
  actor: Actor,
  personId: string,
) {
  const current = await requirePerson(db, actor, personId);
  if (current.userId)
    throw badRequest(`${current.name} sees this group already.`);
  const token = randomBytes(32).toString("base64url");
  await db.transaction(async (tx) => {
    await tx.insert(inviteLink).values({
      tokenHash: hashOf(token),
      personId,
      createdBy: actor.userId,
      expiresAt: new Date(Date.now() + LINK_DAYS * 86_400_000),
    });
    await logActivity(tx, actor, {
      groupId: current.groupId,
      kind: "person_changed",
      text: `made an invite link for ${current.name}`,
    });
  });
  return { url: `${env.BASE_URL}/join/${token}` };
}

// A link works once, while its person has no account and its maker is still in the group,
// so nobody removed from a group gets back in with a link they made.
async function findLink(db: DbOrTx, token: string) {
  const [row] = await db
    .select({
      personId: person.id,
      personName: person.name,
      groupId: group.id,
      groupName: group.name,
      createdBy: inviteLink.createdBy,
      usedBy: inviteLink.usedBy,
      works: sql<boolean>`${inviteLink.usedBy} is null and ${inviteLink.expiresAt} > now() and ${person.userId} is null
        and exists (select 1 from split.person maker where maker.group_id = ${group.id} and maker.user_id = ${inviteLink.createdBy})`,
    })
    .from(inviteLink)
    .innerJoin(person, eq(person.id, inviteLink.personId))
    .innerJoin(group, eq(group.id, person.groupId))
    .where(eq(inviteLink.tokenHash, hashOf(token)));
  return row ?? null;
}

async function isInGroup(db: DbOrTx, groupId: string, userId: string) {
  const [row] = await db
    .select({ id: person.id })
    .from(person)
    .where(and(eq(person.groupId, groupId), eq(person.userId, userId)));
  return row !== undefined;
}

// What the join page shows to anyone with the link. No balances and no other people.
export async function readInviteLink(
  db: DbOrTx,
  token: string,
  viewerId: string | null,
) {
  const link = await findLink(db, token);
  if (!link) return null;
  const joined =
    viewerId !== null && (await isInGroup(db, link.groupId, viewerId));
  // A friend who opens their used link again gets back to the group.
  if (!link.works && !(joined && link.usedBy === viewerId)) return null;
  return {
    groupName: link.groupName,
    personName: link.personName,
    invitedBy: await memberName(db, link.createdBy),
    // Only someone in the group gets its id.
    joinedGroupId: joined ? link.groupId : null,
  };
}

export async function joinByLink(db: DbOrTx, actor: Actor, token: string) {
  return db.transaction(async (tx) => {
    const link = await findLink(tx, token);
    if (!link?.works)
      throw badRequest("This invite link does not work any more.");
    if (await isInGroup(tx, link.groupId, actor.userId))
      throw badRequest("You are already in this group.");
    const [row] = await tx
      .update(person)
      .set({ userId: actor.userId, email: null })
      .where(and(eq(person.id, link.personId), isNull(person.userId)))
      .returning({ id: person.id });
    if (!row) throw badRequest("This invite link does not work any more.");
    await tx
      .update(inviteLink)
      .set({ usedBy: actor.userId })
      .where(eq(inviteLink.personId, link.personId));
    await logActivity(tx, actor, {
      groupId: link.groupId,
      kind: "person_changed",
      text: `joined the group as ${link.personName}`,
    });
    await touchGroup(tx, link.groupId);
    return { groupId: link.groupId };
  });
}
