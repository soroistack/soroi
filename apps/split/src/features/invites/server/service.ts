import type { Actor } from "~/features/groups/server/service";
import type { DbOrTx } from "~/platform/db";
import { messages } from "@soroi/auth/errors";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { logActivity } from "~/features/activity/server/service";
import { group, person } from "~/features/groups/server/schema";
import {
  addPerson,
  checkRoom,
  requireGroup,
  requirePerson,
  touchGroup,
} from "~/features/groups/server/service";
import {
  displayName,
  workspaceMembers,
} from "~/features/members/server/members";
import { auth } from "~/platform/auth";
import { env } from "~/platform/env";

// linked: the e-mail was a workspace member already. email_off: no e-mail is set up, so nothing was sent.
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

// The invite joins the workspace, so the person sees every group in it, in every Soroi app.
async function sendInvite(
  actor: Actor,
  email: string,
  groupId: string,
): Promise<"sent" | "email_off"> {
  const result = await auth.invites.send({
    workspaceId: actor.workspaceId,
    invitedBy: actor.userId,
    email,
    role: "member",
    next: `${env.BASE_URL}/g/${groupId}`,
  });
  if (result.ok) return "sent";
  if (result.error === "email_unavailable") return "email_off";
  if (result.error === "forbidden")
    throw badRequest(
      "Only owners and admins of the workspace can invite people by e-mail.",
    );
  throw badRequest(messages.en[result.error]);
}

// Adds a person by e-mail. A workspace member is linked at once; anyone else gets an invite.
export async function invitePerson(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  input: { email: string; name?: string | null; id?: string },
): Promise<{ id: string; invite: InviteResult }> {
  const email = normalizeEmail(input.email);
  const name = input.name?.trim() || null;
  await requireGroup(db, actor, groupId);
  const member = (await workspaceMembers(db, actor.workspaceId)).find(
    (item) => normalizeEmail(item.email) === email,
  );
  if (member) {
    const made = await addPerson(db, actor, groupId, {
      id: input.id,
      name: name ?? displayName(member),
      userId: member.userId,
    });
    return { id: made.id, invite: "linked" };
  }
  const [waiting] = await db
    .select({ name: person.name })
    .from(person)
    .where(and(eq(person.groupId, groupId), eq(person.email, email)));
  if (waiting)
    throw badRequest(`${waiting.name} is already invited to this group.`);
  await checkRoom(db, groupId);
  const invite = await sendInvite(actor, email, groupId);
  const made = await addPerson(db, actor, groupId, {
    id: input.id,
    name: name ?? nameFromEmail(email),
    email,
  });
  return { id: made.id, invite };
}

export async function resendInvite(
  db: DbOrTx,
  actor: Actor,
  personId: string,
): Promise<{ invite: "sent" }> {
  const current = await requirePerson(db, actor, personId);
  if (!current.email || current.userId)
    throw badRequest(`${current.name} has no invite waiting.`);
  const sent = await sendInvite(actor, current.email, current.groupId);
  if (sent === "email_off")
    throw badRequest(
      "Split cannot send e-mail yet. Try again when e-mail is set up.",
    );
  return { invite: sent };
}

// Links the people invited by the viewer's e-mail once the viewer is in the workspace.
export async function claimInvites(
  db: DbOrTx,
  actor: Actor,
  user: { email: string; emailVerified: boolean },
) {
  if (!user.emailVerified) return;
  const waiting = await db
    .select({ id: person.id, groupId: person.groupId, name: person.name })
    .from(person)
    .innerJoin(group, eq(group.id, person.groupId))
    .where(
      and(
        eq(group.workspaceId, actor.workspaceId),
        eq(person.email, normalizeEmail(user.email)),
        isNull(person.userId),
      ),
    );
  for (const item of waiting) {
    const linked = await db.transaction(async (tx) => {
      const [taken] = await tx
        .select({ id: person.id })
        .from(person)
        .where(
          and(eq(person.groupId, item.groupId), eq(person.userId, actor.userId)),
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
