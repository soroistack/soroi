import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getGroup } from "~/features/entries/server/service";
import {
  addPerson,
  createGroup,
  removePerson,
} from "~/features/groups/server/service";
import {
  joinByLink,
  makeInviteLink,
  readInviteLink,
} from "~/features/invites/server/links";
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
const unverifiedEmail = `unverified-${tag}@soroi.test`;

async function addUser(
  actor: { userId: string },
  email: string,
  role: string | null,
  verified = true,
) {
  await db.execute(
    sql`insert into auth.users (id, email, name, email_verified_at) values (${actor.userId}, ${email}, null, ${verified ? sql`now()` : null})`,
  );
  if (role)
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${actor.userId}, ${role})`,
    );
}

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Invites')`,
  );
  await addUser(owner, ownerEmail, "owner");
  // Shares no workspace with the owner. An e-mail finds the account anyway.
  await addUser(member, memberEmail, null);
});

afterAll(async () => {
  await db.execute(
    sql`delete from split.group where created_by = ${owner.userId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await db.execute(
    sql`delete from auth.users where email in (${ownerEmail}, ${memberEmail}, ${friendEmail}, ${unverifiedEmail})`,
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

  it("links an account with the e-mail at once, without an invite", async () => {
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
    expect(
      (await getGroup(db, member, groupId)).people.some((item) => item.isYou),
    ).toBe(true);

    // Removing the person takes the group away from them.
    await removePerson(db, owner, made.id);
    await expect(getGroup(db, member, groupId)).rejects.toThrow(/not found/);
  });

  it("invites a new person, who is linked once they join", async () => {
    const groupId = await emptyGroup();
    const made = await invitePerson(db, owner, groupId, {
      email: ` ${friendEmail} `,
    });
    expect(made.invite).toBe("sent");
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

    // The friend signs up without a workspace.
    const friend = { userId: randomUUID() };
    await expect(getGroup(db, friend, groupId)).rejects.toThrow(/not found/);
    await addUser(friend, friendEmail, null);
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

  it("invites an account whose e-mail is not verified, instead of linking it", async () => {
    const groupId = await emptyGroup();
    await addUser({ userId: randomUUID() }, unverifiedEmail, null, false);
    const made = await invitePerson(db, owner, groupId, {
      email: unverifiedEmail,
    });
    expect(made.invite).toBe("sent");
    const group = await getGroup(db, owner, groupId);
    expect(group.people.find((item) => item.id === made.id)).toMatchObject({
      userId: null,
      email: unverifiedEmail,
    });
  });
});

describe("invite links", () => {
  const tokenOf = (made: { url: string }) => made.url.split("/join/")[1]!;

  async function groupWithGuest() {
    const groupId = await emptyGroup();
    const guest = await addPerson(db, owner, groupId, { name: "Toomas" });
    return { groupId, guestId: guest.id };
  }

  it("lets one friend take over the guest, once", async () => {
    const { groupId, guestId } = await groupWithGuest();
    const token = tokenOf(await makeInviteLink(db, owner, guestId));
    const second = tokenOf(await makeInviteLink(db, owner, guestId));

    const link = await readInviteLink(db, token, member.userId);
    expect(link).toEqual({
      groupName: "Trip",
      personName: "Toomas",
      invitedBy: ownerEmail,
      joinedGroupId: null,
    });
    await expect(joinByLink(db, owner, token)).rejects.toThrow(/already in/);

    expect(await joinByLink(db, member, token)).toEqual({ groupId });
    const group = await getGroup(db, member, groupId);
    expect(group.people.find((item) => item.isYou)?.id).toBe(guestId);

    // The friend can open the link again to get to the group.
    expect(await readInviteLink(db, token, member.userId)).toMatchObject({
      joinedGroupId: groupId,
    });

    const late = { userId: randomUUID() };
    for (const used of [token, second]) {
      expect(await readInviteLink(db, used, null)).toBeNull();
      await expect(joinByLink(db, late, used)).rejects.toThrow(/not work/);
    }
    await expect(makeInviteLink(db, owner, guestId)).rejects.toThrow(
      /sees this group already/,
    );
  });

  it("stops after 7 days, and when its maker leaves the group", async () => {
    const { groupId, guestId } = await groupWithGuest();
    const token = tokenOf(await makeInviteLink(db, owner, guestId));
    await db.execute(
      sql`update split.invite_link set expires_at = now() where person_id = ${guestId}`,
    );
    await expect(joinByLink(db, member, token)).rejects.toThrow(/not work/);

    const made = await invitePerson(db, owner, groupId, { email: memberEmail });
    const theirs = tokenOf(await makeInviteLink(db, member, guestId));
    expect(await readInviteLink(db, theirs, null)).not.toBeNull();
    await removePerson(db, owner, made.id);
    await expect(joinByLink(db, member, theirs)).rejects.toThrow(/not work/);
  });

  it("only comes from people in the group", async () => {
    const { guestId } = await groupWithGuest();
    await expect(makeInviteLink(db, member, guestId)).rejects.toThrow(
      /not found/,
    );
  });
});
