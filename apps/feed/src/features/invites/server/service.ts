import type { Actor } from "~/features/groups/server/access";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  badRequest,
  inYourGroups,
  notFound,
  requireGroup,
} from "~/features/groups/server/access";
import { group, member } from "~/features/groups/server/schema";
import {
  addMember,
  checkRoom,
  touchGroup,
} from "~/features/groups/server/service";
import { authUser } from "~/features/members/server/auth-tables";
import { displayName, verifiedUser } from "~/features/members/server/members";
import { accountUrl } from "~/platform/account-links";
import { sendEmail } from "~/platform/email";
import { env } from "~/platform/env";

// added: the e-mail has a Soroi account, which is now in the group. email_off: no e-mail is set up, so nothing was sent.
export type InviteResult = "added" | "sent" | "email_off";

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

async function inviterName(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ name: authUser.name, email: authUser.email })
    .from(authUser)
    .where(eq(authUser.id, userId));
  return row ? displayName(row) : "A friend";
}

// Signing up with the e-mail opens the group's feed.
async function sendInvite(
  db: DbOrTx,
  actor: Actor,
  email: string,
  groupId: string,
): Promise<"sent" | "email_off"> {
  const [row] = await db
    .select({ name: group.name })
    .from(group)
    .where(eq(group.id, groupId));
  const groupName = row?.name ?? "a group";
  const inviter = await inviterName(db, actor.userId);
  const feedUrl = `${env.BASE_URL}/?group=${groupId}`;
  const url = accountUrl(
    `/signup?email=${encodeURIComponent(email)}&next=${encodeURIComponent(feedUrl)}`,
  );
  const subject = `${inviter} added you to ${groupName} in Soroi Feed`;
  const text = `${inviter} shares memes, videos and links with you in "${groupName}" on Soroi Feed.\n\nMake a free account with this e-mail address to see them:\n${url}\n\nAlready have one? Sign in with ${email} and the group is there.`;
  const html = `<p>${escape(inviter)} shares memes, videos and links with you in <strong>${escape(groupName)}</strong> on Soroi Feed.</p><p><a href="${escape(url)}">Make a free account</a> with this e-mail address to see them.</p><p>Already have one? Sign in with ${escape(email)} and the group is there.</p>`;
  return (await sendEmail({ to: email, subject, text, html }))
    ? "sent"
    : "email_off";
}

// An account with this e-mail joins at once. Anyone else gets an e-mail and joins when they sign up.
export async function inviteByEmail(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  rawEmail: string,
): Promise<{ invite: InviteResult }> {
  const email = normalizeEmail(rawEmail);
  await requireGroup(db, actor, groupId);
  const account = await verifiedUser(db, email);
  if (account) {
    await addMember(db, actor, groupId, account.userId, { byEmail: true });
    return { invite: "added" };
  }
  const [waiting] = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.groupId, groupId), eq(member.email, email)));
  if (waiting) throw badRequest(`${email} is already invited.`);
  await checkRoom(db, groupId);
  await db.insert(member).values({ groupId, email, addedBy: actor.userId });
  return { invite: await sendInvite(db, actor, email, groupId) };
}

export async function resendInvite(
  db: DbOrTx,
  actor: Actor,
  memberId: string,
): Promise<{ invite: "sent" }> {
  const [row] = await db
    .select()
    .from(member)
    .where(and(eq(member.id, memberId), inYourGroups(member.groupId, actor)));
  if (!row) throw notFound("Invite");
  if (!row.email || row.userId) throw badRequest("No invite is waiting.");
  const sent = await sendInvite(db, actor, row.email, row.groupId);
  if (sent === "email_off")
    throw badRequest(
      "Feed cannot send e-mail yet. Share the invite link instead.",
    );
  return { invite: sent };
}

// Turns the invites for the viewer's verified e-mail into memberships, in every group.
export async function claimInvites(
  db: DbOrTx,
  actor: Actor,
  user: { email: string; emailVerified: boolean },
) {
  if (!user.emailVerified) return;
  const waiting = await db
    .select({ id: member.id, groupId: member.groupId })
    .from(member)
    .where(
      and(eq(member.email, normalizeEmail(user.email)), isNull(member.userId)),
    );
  if (!waiting.length) return;
  const mine = await db
    .select({ groupId: member.groupId })
    .from(member)
    .where(
      and(
        eq(member.userId, actor.userId),
        inArray(
          member.groupId,
          waiting.map((row) => row.groupId),
        ),
      ),
    );
  const already = new Set(mine.map((row) => row.groupId));
  for (const item of waiting) {
    if (already.has(item.groupId)) {
      await db.delete(member).where(eq(member.id, item.id));
      continue;
    }
    await db
      .update(member)
      .set({ userId: actor.userId, email: null })
      .where(and(eq(member.id, item.id), isNull(member.userId)));
    await touchGroup(db, item.groupId);
  }
}
