import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getGroup } from "~/features/entries/server/service";
import { createGroup, removePerson } from "~/features/groups/server/service";
import {
  claimInvites,
  invitePerson,
  nameFromEmail,
  resendInvite,
} from "~/features/invites/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const owner = { userId: randomUUID(), workspaceId };
const member = { userId: randomUUID(), workspaceId };
const tag = workspaceId.slice(0, 8);
const ownerEmail = `owner-${tag}@soroi.test`;
const memberEmail = `member-${tag}@soroi.test`;
const friendEmail = `friend-${tag}@soroi.test`;

async function addUser(
  actor: { userId: string },
  email: string,
  role: string | null,
) {
  await db.execute(
    sql`insert into auth.users (id, email, name, email_verified_at) values (${actor.userId}, ${email}, null, now())`,
  );
  if (role)
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${actor.userId}, ${role})`,
    );
}

async function inviteRow(email: string) {
  const result = await db.execute<{ n: number }>(
    sql`select count(*)::int as n from auth.invites where workspace_id = ${workspaceId} and email = ${email}`,
  );
  return result.rows[0]!.n;
}

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Invites')`,
  );
  await addUser(owner, ownerEmail, "owner");
  await addUser(member, memberEmail, "member");
});

afterAll(async () => {
  await db.execute(sql`delete from split.group where workspace_id = ${workspaceId}`);
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await db.execute(
    sql`delete from auth.users where email in (${ownerEmail}, ${memberEmail}, ${friendEmail})`,
  );
  await pool.end();
});

async function emptyGroup() {
  const { id } = await createGroup(db, owner, {
    name: "Trip",
    currency: "EUR",
    people: [{ name: "Owner", userId: owner.userId }],
  });
  return id;
}

describe("invites by e-mail", () => {
  it("names a person from the e-mail", () => {
    expect(nameFromEmail("mari.tamm@example.com")).toBe("Mari");
    expect(nameFromEmail("jaan@example.com")).toBe("Jaan");
  });

  it("links a workspace member at once, without an invite", async () => {
    const groupId = await emptyGroup();
    const made = await invitePerson(db, owner, groupId, {
      email: memberEmail.toUpperCase(),
    });
    expect(made.invite).toBe("linked");
    const group = await getGroup(db, owner, groupId);
    expect(group.people.find((item) => item.id === made.id)).toMatchObject({
      userId: member.userId,
      email: null,
    });
    expect(await inviteRow(memberEmail)).toBe(0);
  });

  it("invites a new person, who is linked once they join", async () => {
    const groupId = await emptyGroup();
    const made = await invitePerson(db, owner, groupId, {
      email: ` ${friendEmail} `,
    });
    expect(made.invite).toBe("sent");
    expect(await inviteRow(friendEmail)).toBe(1);
    let group = await getGroup(db, owner, groupId);
    expect(group.people.find((item) => item.id === made.id)).toMatchObject({
      name: "Friend",
      userId: null,
      email: friendEmail,
    });

    await expect(
      invitePerson(db, owner, groupId, { email: friendEmail }),
    ).rejects.toThrow(/already invited/);
    await expect(resendInvite(db, owner, made.id)).resolves.toEqual({
      invite: "sent",
    });

    const friend = { userId: randomUUID(), workspaceId };
    await addUser(friend, friendEmail, "member");
    await claimInvites(db, friend, { email: friendEmail, emailVerified: true });
    group = await getGroup(db, friend, groupId);
    expect(group.people.find((item) => item.id === made.id)).toMatchObject({
      userId: friend.userId,
      email: null,
      isYou: true,
    });
    await expect(resendInvite(db, owner, made.id)).rejects.toThrow(
      /no invite waiting/,
    );
  });

  it("lets only owners and admins invite someone new", async () => {
    const groupId = await emptyGroup();
    await expect(
      invitePerson(db, member, groupId, { email: `x-${tag}@soroi.test` }),
    ).rejects.toThrow(/owners and admins/);
    const group = await getGroup(db, owner, groupId);
    expect(group.people).toHaveLength(1);
  });

  it("drops the invite when the last waiting person is removed", async () => {
    const email = `gone-${tag}@soroi.test`;
    const first = await emptyGroup();
    const second = await emptyGroup();
    const a = await invitePerson(db, owner, first, { email, name: "Gone" });
    const b = await invitePerson(db, owner, second, { email });
    await removePerson(db, owner, a.id);
    expect(await inviteRow(email)).toBe(1);
    await removePerson(db, owner, b.id);
    expect(await inviteRow(email)).toBe(0);
  });
});
