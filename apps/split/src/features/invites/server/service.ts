import { createHash } from "node:crypto";
import type { Actor } from "~/features/groups/server/service";
import type { DbOrTx } from "~/platform/db";
import { readExtraEmails } from "@soroi/suite/extra-emails";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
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
import { verifiedUser } from "~/features/members/server/members";
import { accountUrl } from "~/platform/account-links";
import { pool } from "~/platform/db";
import { sendEmail } from "~/platform/email";
import { env } from "~/platform/env";

// The same for every e-mail, so it does not tell who has a Soroi account.
// email_off: no e-mail is set up, so nothing was sent.
export type InviteResult = "sent" | "email_off";

const HOUR = 3600;
const INVITES_PER_HOUR = 30;
const INVITES_TO_ONE_PER_DAY = 5;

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

async function underLimit(
  db: DbOrTx,
  key: string,
  max: number,
  seconds: number,
) {
  const hash = createHash("sha256").update(key).digest("hex");
  const { rows } = await db.execute<{ count: number }>(
    sql`insert into auth.rate_limits as r (key, window_start, count) values (${hash}, now(), 1)
        on conflict (key) do update set
          count = case when r.window_start < now() - make_interval(secs => ${seconds}::int) then 1 else r.count + 1 end,
          window_start = case when r.window_start < now() - make_interval(secs => ${seconds}::int) then now() else r.window_start end
        returning count`,
  );
  return rows[0]!.count <= max;
}

async function limitInvites(db: DbOrTx, actor: Actor, email: string) {
  if (
    !(await underLimit(
      db,
      `split-invite-by:${actor.userId}`,
      INVITES_PER_HOUR,
      HOUR,
    ))
  )
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "You sent many invites. Try again in an hour.",
    });
  if (
    !(await underLimit(
      db,
      `split-invite-to:${email}`,
      INVITES_TO_ONE_PER_DAY,
      24 * HOUR,
    ))
  )
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: `${email} got many invites today. Try again tomorrow.`,
    });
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
  const groupName = row?.name ?? "a group";
  const sent = await sendEmail({
    to: email,
    subject: `${inviter} added you to ${groupName} in Soroi Split`,
    title: `${inviter} added you to ${groupName}`,
    mark: groupName,
    body: [
      `${inviter} shares costs with you. Make a free account with this e-mail address to see the group and your balance.`,
      { button: "Make a free account", url },
      `Already have one? Sign in with ${email} and the group is there. The others see your payment details only after you join.`,
    ],
  });
  return sent ? "sent" : "email_off";
}

// Adds a person by e-mail and sends them an invite. An account with that e-mail gets the same.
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
    const [member] = await db
      .select({ id: person.id })
      .from(person)
      .where(
        and(
          eq(person.groupId, groupId),
          eq(person.userId, account.userId),
          isNull(person.email),
        ),
      );
    if (member) throw badRequest("That member is already in the group.");
  }
  const [waiting] = await db
    .select({ name: person.name })
    .from(person)
    .where(and(eq(person.groupId, groupId), eq(person.email, email)));
  if (waiting)
    throw badRequest(`${waiting.name} is already invited to this group.`);
  await checkRoom(db, groupId);
  await limitInvites(db, actor, email);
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
  if (!current.email)
    throw badRequest(`${current.name} has no invite waiting.`);
  await limitInvites(db, actor, current.email);
  const sent = await sendInvite(db, actor, current.email, current.groupId);
  if (sent === "email_off")
    throw badRequest(
      "Split cannot send e-mail yet. Try again when e-mail is set up.",
    );
  return { invite: sent };
}

// Shows the viewer the groups that wait for any of their confirmed e-mails. The others see no change until they join.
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
    .select({ id: person.id, groupId: person.groupId })
    .from(person)
    .where(and(inArray(person.email, emails), isNull(person.userId)));
  for (const item of waiting) {
    await db.transaction(async (tx) => {
      const [taken] = await tx
        .select({ id: person.id, email: person.email })
        .from(person)
        .where(
          and(
            eq(person.groupId, item.groupId),
            eq(person.userId, actor.userId),
          ),
        );
      if (taken?.email) return;
      // Already in the group under another person: only the invite mark goes.
      await tx
        .update(person)
        .set(taken ? { email: null } : { userId: actor.userId })
        .where(and(eq(person.id, item.id), isNull(person.userId)));
    });
  }
}

export async function joinGroup(db: DbOrTx, actor: Actor, groupId: string) {
  await requireGroup(db, actor, groupId);
  const [waiting] = await db
    .select({ name: person.name })
    .from(person)
    .where(
      and(
        eq(person.groupId, groupId),
        eq(person.userId, actor.userId),
        isNotNull(person.email),
      ),
    );
  if (!waiting) return;
  await db.transaction((tx) =>
    logActivity(tx, actor, {
      groupId,
      kind: "person_changed",
      text: `joined the group as ${waiting.name}`,
    }),
  );
  await touchGroup(db, groupId);
}
