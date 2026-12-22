import type { Actor } from "~/features/groups/server/service";
import type { DbOrTx } from "~/platform/db";
import { readExtraEmails } from "@soroi/suite/extra-emails";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { logActivity } from "~/features/activity/server/service";
import { group, person } from "~/features/groups/server/schema";
import {
  addPerson,
  checkRoom,
  memberName,
  requireGroup,
  requirePerson,
  touchGroup,
} from "~/features/groups/server/service";
import { displayName, verifiedUser } from "~/features/members/server/members";
import { accountUrl } from "~/platform/account-links";
import { pool } from "~/platform/db";
import { escapeHtml as escape, sendEmail } from "~/platform/email";
import { env } from "~/platform/env";

// linked: the e-mail has a Soroi account already. email_off: no e-mail is set up, so nothing was sent.
export type InviteResult = "linked" | "sent" | "email_off";

const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

// "mari.tamm@example.com" gives "Mari".
export function nameFromEmail(email: string) {
  const first = email.split("@")[0]!.split(/[._+-]/)[0] || email;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

// The invite joins only this group. Signing up with the e-mail opens it.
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
  const inviter = await memberName(db, actor.userId);
  const groupUrl = `${env.BASE_URL}/g/${groupId}`;
  const url = accountUrl(
    `/signup?email=${encodeURIComponent(email)}&next=${encodeURIComponent(groupUrl)}`,
  );
  const subject = `${inviter} added you to ${row?.name ?? "a group"} in Soroi Split`;
  const text = `${inviter} shares costs with you in "${row?.name ?? "a group"}" on Soroi Split.\n\nMake a free account with this e-mail address to see the group and your balance:\n${url}\n\nAlready have one? Sign in with ${email} and the group is there.`;
  const html = `<p>${escape(inviter)} shares costs with you in <strong>${escape(row?.name ?? "a group")}</strong> on Soroi Split.</p><p><a href="${escape(url)}">Make a free account</a> with this e-mail address to see the group and your balance.</p><p>Already have one? Sign in with ${escape(email)} and the group is there.</p>`;
  return (await sendEmail({ to: email, subject, text, html }))
    ? "sent"
    : "email_off";
}

// Adds a person by e-mail. An account with that e-mail is linked at once; anyone else gets an invite.
export async function invitePerson(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  input: { email: string; name?: string | null; id?: string },
): Promise<{ id: string; invite: InviteResult }> {
  const email = normalizeEmail(input.email);
  const name = input.name?.trim() || null;
  await requireGroup(db, actor, groupId);
  const account = await verifiedUser(db, email);
  if (account) {
    const made = await addPerson(
      db,
      actor,
      groupId,
      {
        id: input.id,
        name: name ?? displayName(account),
        userId: account.userId,
      },
      { byEmail: true },
    );
    return { id: made.id, invite: "linked" };
  }
  const [waiting] = await db
    .select({ name: person.name })
    .from(person)
    .where(and(eq(person.groupId, groupId), eq(person.email, email)));
  if (waiting)
    throw badRequest(`${waiting.name} is already invited to this group.`);
  await checkRoom(db, groupId);
  const made = await addPerson(db, actor, groupId, {
    id: input.id,
    name: name ?? nameFromEmail(email),
    email,
  });
  return { id: made.id, invite: await sendInvite(db, actor, email, groupId) };
}

export async function resendInvite(
  db: DbOrTx,
  actor: Actor,
  personId: string,
): Promise<{ invite: "sent" }> {
  const current = await requirePerson(db, actor, personId);
  if (!current.email || current.userId)
    throw badRequest(`${current.name} has no invite waiting.`);
  const sent = await sendInvite(db, actor, current.email, current.groupId);
  if (sent === "email_off")
    throw badRequest(
      "Split cannot send e-mail yet. Try again when e-mail is set up.",
    );
  return { invite: sent };
}

// Links the people invited by any confirmed e-mail of the viewer, in every group.
export async function claimInvites(
  db: DbOrTx,
  actor: Actor,
  user: { email: string; emailVerified: boolean },
) {
  if (!user.emailVerified) return;
  const emails = [
    normalizeEmail(user.email),
    ...(await readExtraEmails(pool, actor.userId)),
  ];
  const waiting = await db
    .select({ id: person.id, groupId: person.groupId, name: person.name })
    .from(person)
    .where(and(inArray(person.email, emails), isNull(person.userId)));
  for (const item of waiting) {
    const linked = await db.transaction(async (tx) => {
      const [taken] = await tx
        .select({ id: person.id })
        .from(person)
        .where(
          and(
            eq(person.groupId, item.groupId),
            eq(person.userId, actor.userId),
          ),
        );
      // Already in the group under another person: only the invite mark goes.
      const [row] = await tx
        .update(person)
        .set(taken ? { email: null } : { userId: actor.userId, email: null })
        .where(and(eq(person.id, item.id), isNull(person.userId)))
        .returning({ id: person.id });
      if (!row || taken) return false;
      await logActivity(tx, actor, {
        groupId: item.groupId,
        kind: "person_changed",
        text: `joined the group as ${item.name}`,
      });
      return true;
    });
    if (linked) await touchGroup(db, item.groupId);
  }
}
