import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getGroup } from "~/features/entries/server/service";
import {
  createGroup,
  removePerson,
  updatePerson,
} from "~/features/groups/server/service";
import {
  claimInvites,
  invitePerson,
  joinGroup,
  nameFromEmail,
  resendInvite,
} from "~/features/invites/server/service";
import { peopleKnownTo } from "~/features/members/server/members";
import { detailsFor, saveMethod } from "~/features/payments/server/service";
import { pull } from "~/features/sync/server/pull";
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
  await db.execute(
    sql`delete from split.payment_method where user_id = ${member.userId}`,
  );
  await db.execute(
    sql`delete from split.payment_log where user_id = ${member.userId}`,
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

  it("hides an account and its payment details until the person joins", async () => {
    const groupId = await emptyGroup();
    await saveMethod(db, member, { kind: "paypal", value: "secretmember" });
    const made = await invitePerson(db, owner, groupId, {
      email: memberEmail.toUpperCase(),
    });
    expect(made.invite).toBe("sent");
    await claimInvites(db, member, { email: memberEmail, emailVerified: true });
    await updatePerson(db, owner, made.id, { userId: null });

    const before = await getGroup(db, owner, groupId);
    expect(before.people.find((item) => item.id === made.id)).toMatchObject({
      userId: null,
      email: memberEmail,
      payTo: [],
    });
    expect(
      (await pull(db, owner)).people.find((item) => item.id === made.id),
    ).toMatchObject({ userId: null });
    expect(await detailsFor(db, owner, groupId, made.id)).toMatchObject({
      status: "invited",
      methods: [],
    });
    expect(
      (await peopleKnownTo(db, owner.userId)).map((item) => item.userId),
    ).not.toContain(member.userId);

    expect((await getGroup(db, member, groupId)).askToJoin).toBe(true);
    await joinGroup(db, member, groupId);
    expect((await getGroup(db, member, groupId)).askToJoin).toBe(false);
    expect(await detailsFor(db, owner, groupId, made.id)).toMatchObject({
      status: "ready",
      methods: [{ value: "secretmember" }],
    });

    // Removing the person takes the group away from them.
    await removePerson(db, owner, made.id);
    await expect(getGroup(db, member, groupId)).rejects.toThrow(/not found/);
  });

  it("stops after five invites to one e-mail in a day", async () => {
    const groupId = await emptyGroup();
    const made = await invitePerson(db, owner, groupId, {
      email: `flood-${tag}@soroi.test`,
    });
    for (let sent = 1; sent < 5; sent++) await resendInvite(db, owner, made.id);
    await expect(resendInvite(db, owner, made.id)).rejects.toThrow(
      /many invites today/,
    );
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
    await joinGroup(db, friend, groupId);
    await expect(resendInvite(db, owner, made.id)).rejects.toThrow(
      /no invite waiting/,
    );
  });

  it("links an invite to an extra e-mail of the account", async () => {
    const groupId = await emptyGroup();
    const extra = `extra-${tag}@soroi.test`;
    const made = await invitePerson(db, owner, groupId, { email: extra });
    expect(made.invite).toBe("sent");
    await db.execute(
      sql`insert into auth.user_emails (email, user_id) values (${extra}, ${member.userId})`,
    );
    await claimInvites(db, member, { email: memberEmail, emailVerified: true });
    const group = await getGroup(db, member, groupId);
    expect(group.people.find((item) => item.id === made.id)).toMatchObject({
      userId: member.userId,
      isYou: true,
    });
  });

  it("finds an account by its extra e-mail, so nobody is in a group twice", async () => {
    const groupId = await emptyGroup();
    const extra = `second-${tag}@soroi.test`;
    await db.execute(
      sql`insert into auth.user_emails (email, user_id) values (${extra}, ${member.userId})`,
    );
    await invitePerson(db, owner, groupId, { email: memberEmail });
    await claimInvites(db, member, { email: memberEmail, emailVerified: true });
    await joinGroup(db, member, groupId);
    await expect(
      invitePerson(db, owner, groupId, { email: extra }),
    ).rejects.toThrow();
    expect((await getGroup(db, owner, groupId)).people).toHaveLength(2);
  });

  it("shows colleagues the e-mail a person picked for the workspace", async () => {
    const colleague = { userId: randomUUID() };
    const work = `colleague-work-${tag}@soroi.test`;
    await addUser(colleague, unverifiedEmail, "member");
    await db.execute(
      sql`update auth.members set email = ${work} where user_id = ${colleague.userId}`,
    );
    const shown = async (viewerId: string) =>
      (await peopleKnownTo(db, viewerId)).find(
        (item) => item.userId === colleague.userId,
      )?.email;
    expect(await shown(owner.userId)).toBe(work);
    expect(await shown(colleague.userId)).toBe(unverifiedEmail);
    await db.execute(
      sql`delete from auth.users where id = ${colleague.userId}`,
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
