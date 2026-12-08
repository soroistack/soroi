import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createGroup,
  joinByInvite,
  leaveGroup,
  removeMember,
  getGroup,
} from "~/features/groups/server/service";
import { claimInvites, inviteByEmail } from "~/features/invites/server/service";
import {
  addComment,
  createPost,
  deletePost,
  getPost,
  listFeed,
  toggleReaction,
} from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";

const tag = randomUUID().slice(0, 8);
const mari = { userId: randomUUID() };
const jaan = { userId: randomUUID() };
const liis = { userId: randomUUID() };
const emails = [mari, jaan, liis].map(
  (_, index) => `feed-${index}-${tag}@soroi.test`,
);

async function addUser(actor: { userId: string }, email: string) {
  await db.execute(
    sql`insert into auth.users (id, email, name, email_verified_at) values (${actor.userId}, ${email}, null, now())`,
  );
}

async function tokenOf(groupId: string) {
  const rows = await db.execute<{ invite_token: string }>(
    sql`select invite_token from feed.group where id = ${groupId}`,
  );
  return rows.rows[0]!.invite_token;
}

let groupA = "";
let groupB = "";

beforeAll(async () => {
  await addUser(mari, emails[0]!);
  await addUser(jaan, emails[1]!);
  await addUser(liis, emails[2]!);
  // Mari is in both groups. Jaan only in A, Liis only in B.
  groupA = (await createGroup(db, mari, { name: "A" })).id;
  groupB = (await createGroup(db, mari, { name: "B" })).id;
  await joinByInvite(db, jaan, await tokenOf(groupA));
  await joinByInvite(db, liis, await tokenOf(groupB));
});

afterAll(async () => {
  await db.execute(
    sql`delete from feed.post where author_id in (${mari.userId}, ${jaan.userId}, ${liis.userId})`,
  );
  await db.execute(
    sql`delete from feed.group where created_by in (${mari.userId}, ${jaan.userId}, ${liis.userId})`,
  );
  await db.execute(
    sql`delete from auth.users where id in (${mari.userId}, ${jaan.userId}, ${liis.userId})`,
  );
  await pool.end();
});

const ids = async (actor: { userId: string }, groupId?: string) =>
  (await listFeed(db, actor, { groupId })).posts.map((post) => post.id);

describe("who sees a post", () => {
  it("shows a post to everyone in its group, the same post for each", async () => {
    const made = await createPost(db, jaan, {
      groupIds: [groupA],
      text: "for A",
    });
    expect(await ids(mari)).toContain(made.id);
    expect(await ids(jaan)).toContain(made.id);
    const forMari = (await getPost(db, mari, made.id)).post;
    const forJaan = (await getPost(db, jaan, made.id)).post;
    expect(forMari.text).toBe(forJaan.text);
    expect(forMari.author).toEqual(forJaan.author);
  });

  it("hides a post of group A from people only in group B", async () => {
    const made = await createPost(db, mari, {
      groupIds: [groupA],
      text: "A only",
    });
    expect(await ids(liis)).not.toContain(made.id);
    await expect(getPost(db, liis, made.id)).rejects.toThrow("not found");
    await expect(addComment(db, liis, made.id, "hi")).rejects.toThrow(
      "not found",
    );
    await expect(toggleReaction(db, liis, made.id, "😂")).rejects.toThrow(
      "not found",
    );
    await expect(listFeed(db, liis, { groupId: groupA })).rejects.toThrow(
      "not found",
    );
  });

  it("shows a post shared to two groups in both, naming only the viewer's groups", async () => {
    const made = await createPost(db, mari, {
      groupIds: [groupA, groupB],
      text: "both",
    });
    expect(await ids(jaan, groupA)).toContain(made.id);
    expect(await ids(liis, groupB)).toContain(made.id);
    const forLiis = (await getPost(db, liis, made.id)).post;
    expect(forLiis.groups.map((group) => group.name)).toEqual(["B"]);
  });

  it("refuses to share to a group the author is not in", async () => {
    await expect(
      createPost(db, liis, { groupIds: [groupA], text: "sneaky" }),
    ).rejects.toThrow("not found");
  });

  it("puts the newest post first", async () => {
    const first = await createPost(db, mari, { groupIds: [groupB], text: "1" });
    const second = await createPost(db, mari, {
      groupIds: [groupB],
      text: "2",
    });
    const order = await ids(liis, groupB);
    expect(order.indexOf(second.id)).toBeLessThan(order.indexOf(first.id));
  });

  it("pages with a cursor without losing or repeating posts", async () => {
    for (let i = 0; i < 4; i++)
      await createPost(db, jaan, { groupIds: [groupA], text: `page ${i}` });
    const all = await ids(jaan, groupA);
    const seen: string[] = [];
    let cursor = null;
    do {
      const page: Awaited<ReturnType<typeof listFeed>> = await listFeed(
        db,
        jaan,
        { groupId: groupA, cursor, limit: 2 },
      );
      seen.push(...page.posts.map((post) => post.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(all);
  });
});

describe("reactions and comments", () => {
  it("toggles a reaction and shows comments to the group", async () => {
    const made = await createPost(db, mari, {
      groupIds: [groupA],
      text: "lol",
    });
    expect((await toggleReaction(db, jaan, made.id, "😂")).on).toBe(true);
    await addComment(db, jaan, made.id, "  good one  ");
    const seen = (await getPost(db, mari, made.id)).post;
    expect(seen.reactions).toEqual([
      expect.objectContaining({ emoji: "😂", count: 1, mine: false }),
    ]);
    expect(seen.comments.map((row) => row.text)).toEqual(["good one"]);
    expect((await toggleReaction(db, jaan, made.id, "😂")).on).toBe(false);
  });

  it("lets only the author delete a post", async () => {
    const made = await createPost(db, mari, { groupIds: [groupA], text: "x" });
    await expect(deletePost(db, jaan, made.id)).rejects.toThrow("not found");
    await deletePost(db, mari, made.id);
    expect(await ids(jaan)).not.toContain(made.id);
  });
});

describe("group membership", () => {
  it("takes a group's posts away from a member who leaves, and gives the owner role on", async () => {
    const group = (await createGroup(db, mari, { name: "Leaving" })).id;
    await joinByInvite(db, jaan, await tokenOf(group));
    const made = await createPost(db, mari, { groupIds: [group], text: "bye" });
    await leaveGroup(db, mari, group);
    expect(await ids(jaan, group)).toContain(made.id);
    const detail = await getGroup(db, jaan, group);
    expect(detail.role).toBe("owner");
    await leaveGroup(db, jaan, group);
    const left = await db.execute(
      sql`select 1 from feed.group where id = ${group}`,
    );
    expect(left.rows).toHaveLength(0);
  });

  it("lets only the owner remove members, and a removed member loses the posts", async () => {
    const group = (await createGroup(db, mari, { name: "Remove" })).id;
    await joinByInvite(db, jaan, await tokenOf(group));
    await joinByInvite(db, liis, await tokenOf(group));
    const made = await createPost(db, mari, { groupIds: [group], text: "hi" });
    const detail = await getGroup(db, mari, group);
    const liisRow = detail.members.find((row) => row.userId === liis.userId)!;
    await expect(removeMember(db, jaan, liisRow.id)).rejects.toThrow("owner");
    await removeMember(db, mari, liisRow.id);
    expect(await ids(liis)).not.toContain(made.id);
  });

  it("adds an invited e-mail when that person signs in", async () => {
    const group = (await createGroup(db, jaan, { name: "Invite" })).id;
    const email = `later-${tag}@soroi.test`;
    const later = { userId: randomUUID() };
    expect((await inviteByEmail(db, jaan, group, email)).invite).not.toBe(
      "added",
    );
    await addUser(later, email);
    await claimInvites(db, later, { email, emailVerified: true });
    expect((await getGroup(db, later, group)).members).toHaveLength(2);
    await db.execute(sql`delete from feed.group where id = ${group}`);
    await db.execute(sql`delete from auth.users where id = ${later.userId}`);
  });
});
