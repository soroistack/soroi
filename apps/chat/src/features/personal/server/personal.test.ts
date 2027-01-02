import { createHash, randomUUID } from "node:crypto";
import { stat, writeFile } from "node:fs/promises";
import type { LiveEvent } from "~/features/live/server/live-bus";
import type { Actor } from "~/platform/actor";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startCall } from "~/features/calls/server/service";
import { channel } from "~/features/channels/server/schema";
import {
  browseChannels,
  createChannel,
  getChannel,
  joinChannel,
  markRead,
  openDirect,
  sidebar,
  unreadChannelCounts,
} from "~/features/channels/server/service";
import { setReaction } from "~/features/emojis/server/reactions";
import { attachment } from "~/features/files/server/schema";
import { serveFile } from "~/features/files/server/serve";
import { ensureFileFolder, filePath } from "~/features/files/server/storage";
import { publish, subscribe } from "~/features/live/server/live-bus";
import { tools } from "~/features/mcp/server/tools";
import {
  activity,
  deleteMessage,
  editMessage,
  getThread,
  listMessages,
  sendMessage,
} from "~/features/messages/server/service";
import { personalActor } from "~/features/personal/server/actor";
import { block, unblock } from "~/features/personal/server/blocks";
import { personalChats, personalNames } from "~/features/personal/server/chats";
import {
  answerInvite,
  createGroup,
  groupPeople,
  inviteToGroup,
  leaveGroup,
  receivedInvites,
} from "~/features/personal/server/groups";
import {
  acceptLink,
  answerRequest,
  makeLink,
  MAX_REQUESTS_A_DAY,
  readLink,
  receivedRequests,
  requestChat,
  sentRequests,
  withdrawRequest,
} from "~/features/personal/server/requests";
import {
  personalLink,
  personalRequest,
} from "~/features/personal/server/schema";
import { pull } from "~/features/sync/server/pull";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();

function person(name: string) {
  const userId = randomUUID();
  return {
    name,
    account: {
      email: `${name.split(" ")[0]!.toLowerCase()}-${userId.slice(0, 8)}@soroi.test`,
      emailVerified: true,
    },
    me: { userId, workspaceId: PERSONAL_SPACE, isAdmin: false } as Actor,
    atWork: { userId, workspaceId, isAdmin: name === "Mari Tamm" } as Actor,
  };
}
type Person = ReturnType<typeof person>;

// Mari and Jaan also work together, and Mari owns the workspace. Liis and Siim have no workspace.
const mari = person("Mari Tamm");
const jaan = person("Jaan Kask");
const liis = person("Liis Lepp");
const siim = person("Siim Saar");
const everyone = [mari, jaan, liis, siim];
const ids = everyone.map((who) => who.me.userId);

async function clear() {
  await db.delete(channel).where(eq(channel.workspaceId, workspaceId));
  await db.delete(channel).where(inArray(channel.createdBy, ids));
  await db
    .delete(personalRequest)
    .where(inArray(personalRequest.fromUserId, ids));
  await db.delete(personalLink).where(inArray(personalLink.userId, ids));
  for (const id of ids)
    await db.execute(
      sql`delete from chat.personal_block where user_id = ${id}`,
    );
}

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Personal test')`,
  );
  for (const who of everyone)
    await db.execute(
      sql`insert into auth.users (id, email, name, email_verified_at) values (${who.me.userId}, ${who.account.email}, ${who.name}, now())`,
    );
  for (const who of [mari, jaan])
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${who.me.userId}, ${who === mari ? "owner" : "member"})`,
    );
});

beforeEach(clear);

afterAll(async () => {
  await clear();
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  for (const id of ids)
    await db.execute(sql`delete from auth.users where id = ${id}`);
  await pool.end();
});

/** The chat of two people, by the link of the first. */
async function connect(a: Person, b: Person) {
  const { code } = await makeLink(db, a.me);
  return (await acceptLink(db, b.me, code)).channelId;
}

const say = (
  who: Person,
  channelId: string,
  body: string,
  replyToId?: string,
) => sendMessage(db, who.me, { channelId, body, replyToId });

async function group(name: string, maker: Person, others: Person[]) {
  for (const other of others) await connect(maker, other);
  const { id } = await createGroup(db, maker.me, {
    name,
    userIds: others.map((other) => other.me.userId),
  });
  for (const other of others)
    await answerInvite(db, other.me, { channelId: id, answer: "accept" });
  return id;
}

async function savedFile(who: Person, channelId: string, messageId: string) {
  const id = randomUUID();
  await ensureFileFolder(id);
  await writeFile(filePath(id), "secret");
  await db.insert(attachment).values({
    id,
    workspaceId: PERSONAL_SPACE,
    channelId,
    messageId,
    uploaderId: who.me.userId,
    name: "note.txt",
    type: "text/plain",
    size: 6,
  });
  return id;
}

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

async function browser(who: Person) {
  const token = `${randomUUID()}${randomUUID()}`;
  await db.execute(
    sql`insert into auth.sessions (id, user_id, method, workspace_id, expires_at) values (${sha256(token)}, ${who.me.userId}, 'password', ${who === mari || who === jaan ? workspaceId : null}, now() + interval '90 days')`,
  );
  return { cookie: `soroi_session=${token}` };
}

async function app(who: Person, workspace: string | null) {
  const token = `ch_${randomUUID()}${randomUUID()}`;
  await db.execute(
    sql`insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes) values (${sha256(token)}, ${who.me.userId}, ${workspace}, 'Phone', 'ch_phone', 'chat')`,
  );
  return { authorization: `Bearer ${token}` };
}

async function fileStatus(headers: Record<string, string>, id: string) {
  const response = await serveFile(
    new Request(`${env.BASE_URL}/api/files/${id}`, { headers }),
    id,
  );
  await response.body?.cancel();
  return response.status;
}

describe("work and private", () => {
  it("shows nothing personal in a workspace, also to its owner who is in the chat", async () => {
    const chat = await connect(mari, jaan);
    const sent = await say(jaan, chat, "Birthday plan @Mari Tamm");
    const reply = await say(mari, chat, "Shh", sent.id);
    await say(jaan, chat, "Cake at six", sent.id);
    const boss = mari.atWork;

    const work = await sidebar(db, boss);
    expect(work.directs).toEqual([]);
    expect((await browseChannels(db, boss)).map((item) => item.name)).toEqual([
      "general",
    ]);
    expect((await activity(db, boss, {})).items).toEqual([]);
    expect(
      await unreadChannelCounts(db, boss.userId, [boss.workspaceId]),
    ).toEqual({});
    const synced = await pull(db, boss);
    expect(synced.messages).toEqual([]);
    expect(synced.channels.map((item) => item.name)).toEqual(["general"]);
    expect(synced.memberships).toHaveLength(1);

    for (const attempt of [
      () => getChannel(db, boss, chat),
      () => listMessages(db, boss, { channelId: chat }),
      () => markRead(db, boss, chat, 1),
      () => sendMessage(db, boss, { channelId: chat, body: "Hi" }),
      // The person's own message id does not open it either.
      () => sendMessage(db, boss, { id: reply.id, channelId: chat, body: "x" }),
      () => startCall(db, boss, { channelId: chat }),
    ])
      await expect(attempt()).rejects.toThrow("No such channel");
    for (const attempt of [
      () => getThread(db, boss, sent.id),
      () => editMessage(db, boss, { id: reply.id, body: "x" }),
      () => deleteMessage(db, boss, sent.id),
      () =>
        setReaction(db, boss, { messageId: sent.id, emoji: "👍", on: true }),
    ])
      await expect(attempt()).rejects.toThrow("No such message");
  });

  it("keeps workspace channels and direct messages out of the personal space", async () => {
    const room = await createChannel(db, mari.atWork, { name: "plans" });
    await joinChannel(db, jaan.atWork, room.id);
    const direct = await openDirect(db, mari.atWork, jaan.me.userId);
    for (const id of [room.id, direct.id])
      await expect(getChannel(db, mari.me, id)).rejects.toThrow(
        "No such channel",
      );
    expect((await personalChats(db, mari.me)).directs).toEqual([]);
    // The same two people have two chats that do not mix.
    expect(await connect(mari, jaan)).not.toBe(direct.id);
  });

  it("tells agents nothing", async () => {
    const chat = await connect(jaan, mari);
    const other = await connect(mari, liis);
    const sent = await say(liis, other, "Private words");
    const ctx = {
      db,
      actor: { ...mari.atWork, canWrite: true, clientName: "Claude Code" },
      baseUrl: env.BASE_URL,
    };
    const run = (name: string, input: unknown) =>
      tools.find((tool) => tool.name === name)!.run(ctx, input);

    const list = JSON.stringify(await run("list_channels", {}));
    for (const text of [chat, other, "Liis"]) expect(list).not.toContain(text);
    for (const ref of [other, liis.name, liis.account.email]) {
      await expect(run("read_messages", { channel: ref })).rejects.toThrow(
        "No channel or person",
      );
      await expect(
        run("post_message", { channel: ref, text: "Hi" }),
      ).rejects.toThrow("No channel or person");
    }
    await expect(
      run("read_messages", { channel: "general", thread: sent.id }),
    ).rejects.toThrow("No such message");
    await expect(
      run("add_reaction", { message: sent.id, emoji: "👍" }),
    ).rejects.toThrow("No such message");
  });

  it("opens for a browser and an app signed in to everything, not for an API token of a workspace", async () => {
    const user = { id: mari.me.userId };
    const as = (method: string, workspace: string | null) =>
      personalActor({ user, session: { method, workspaceId: workspace } });
    expect(as("token", workspaceId)).toBeNull();
    expect(as("token", null)).toEqual(mari.me);
    expect(as("password", workspaceId)).toEqual(mari.me);
    expect(personalActor(null)).toBeNull();
  });

  it("gives a file only to people in the chat, in the browser", async () => {
    const chat = await connect(mari, liis);
    const sent = await say(liis, chat, "See this");
    const file = await savedFile(liis, chat, sent.id);
    expect(await fileStatus(await browser(mari), file)).toBe(200);
    expect(await fileStatus(await browser(liis), file)).toBe(200);
    expect(await fileStatus(await browser(jaan), file)).toBe(404);
    expect(await fileStatus(await browser(siim), file)).toBe(404);
    expect(await fileStatus(await app(mari, workspaceId), file)).toBe(404);
    expect(await fileStatus(await app(mari, null), file)).toBe(200);
    expect(await fileStatus(await app(jaan, null), file)).toBe(404);
    expect(await fileStatus({}, file)).toBe(401);

    const { directs } = await personalChats(db, mari.me);
    expect(directs.find((item) => item.id === chat)?.last?.fileName).toBe(
      "note.txt",
    );
    expect((await say(mari, chat, "Thanks", sent.id)).replyTo?.fileName).toBe(
      "note.txt",
    );
  });

  it("cannot hold a channel everyone may read, nor send an event to everyone", async () => {
    await expect(
      createChannel(db, mari.me, { name: "leak" }),
    ).rejects.toThrow();
    const heard: LiveEvent[] = [];
    const stop = subscribe(PERSONAL_SPACE, siim.me.userId, (event) =>
      heard.push(event),
    );
    const event = {
      workspaceId: PERSONAL_SPACE,
      channelId: "",
      kind: "message" as const,
    };
    publish({ ...event, audience: null });
    publish({ ...event, audience: [mari.me.userId] });
    expect(heard).toEqual([]);
    publish({ ...event, audience: [siim.me.userId] });
    expect(heard).toHaveLength(1);
    stop();
  });

  it("shows names without e-mails", async () => {
    const chat = await connect(mari, liis);
    const names = await personalNames(db, liis.me);
    expect(names.map((item) => [item.name, item.email])).toEqual([
      ["Liis Lepp", ""],
      ["Mari Tamm", ""],
    ]);
    // An address in a message must not turn into the name of its owner.
    const sent = await say(liis, chat, `Is it @${mari.account.email}?`);
    expect(sent.body).toContain(mari.account.email);
  });
});

describe("asking by e-mail", () => {
  const ask = (from: Person, email: string) =>
    requestChat(db, from.me, from.account, email);
  const inbox = (who: Person) => receivedRequests(db, who.me, who.account);

  it("answers the same with and without an account", async () => {
    const real = await ask(mari, ` ${liis.account.email.toUpperCase()} `);
    const missing = await ask(mari, "nobody-here@soroi.test");
    expect(real).toEqual(missing);
    const sent = await sentRequests(db, mari.me);
    expect(sent.map((item) => Object.keys(item))).toEqual([
      ["id", "email", "createdAt"],
      ["id", "email", "createdAt"],
    ]);
    expect(await inbox(liis)).toMatchObject([
      { from: { name: "Mari Tamm" }, email: mari.account.email },
    ]);
    expect(await inbox(siim)).toEqual([]);
    // No chat before the yes, and no names.
    expect((await personalChats(db, mari.me)).directs).toEqual([]);
    expect(await personalNames(db, mari.me)).toHaveLength(1);
  });

  it("reaches only a confirmed address, and only the person asked may answer", async () => {
    await ask(mari, liis.account.email);
    const unproven = { ...liis.account, emailVerified: false };
    expect(await receivedRequests(db, siim.me, unproven)).toEqual([]);
    const [request] = await inbox(liis);
    await expect(
      answerRequest(db, siim.me, siim.account, {
        id: request!.id,
        answer: "accept",
      }),
    ).rejects.toThrow("not open any more");
    const { channelId } = await answerRequest(db, liis.me, liis.account, {
      id: request!.id,
      answer: "accept",
    });
    expect((await personalChats(db, mari.me)).directs).toMatchObject([
      { id: channelId, people: [liis.me.userId] },
    ]);
    expect(await sentRequests(db, mari.me)).toEqual([]);
    expect(await ask(mari, liis.account.email)).toEqual({ channelId });
  });

  it("does not tell the sender about a no, and does not ask again", async () => {
    await ask(mari, liis.account.email);
    const before = await sentRequests(db, mari.me);
    await answerRequest(db, liis.me, liis.account, {
      id: before[0]!.id,
      answer: "decline",
    });
    expect(await sentRequests(db, mari.me)).toEqual(before);
    await withdrawRequest(db, mari.me, before[0]!.id);
    expect(await ask(mari, liis.account.email)).toEqual({ channelId: null });
    expect(await inbox(liis)).toEqual([]);
  });

  it("limits how many people one person asks a day", async () => {
    await Promise.all(
      Array.from({ length: MAX_REQUESTS_A_DAY }, (_, at) =>
        ask(siim, `person-${at}@soroi.test`),
      ),
    );
    await expect(ask(siim, "one-more@soroi.test")).rejects.toThrow("a day");
  });
});

describe("many answers at once", () => {
  it("does not use up the database connections", async () => {
    // More people than the pool has connections, so nobody may wait for a second one.
    const senders = Array.from({ length: 12 }, () => randomUUID());
    for (const id of senders)
      await db.execute(
        sql`insert into auth.users (id, email, name) values (${id}, ${`${id}@soroi.test`}, 'Sender')`,
      );
    const asked = await db
      .insert(personalRequest)
      .values(
        senders.map((fromUserId) => ({
          fromUserId,
          email: liis.account.email,
        })),
      )
      .returning({ id: personalRequest.id });
    try {
      await Promise.all(
        asked.map(({ id }) =>
          answerRequest(db, liis.me, liis.account, { id, answer: "accept" }),
        ),
      );
      expect((await personalChats(db, liis.me)).directs).toHaveLength(12);
    } finally {
      for (const id of senders)
        await db.execute(sql`delete from auth.users where id = ${id}`);
      await db
        .delete(personalRequest)
        .where(inArray(personalRequest.fromUserId, senders));
    }
  });
});

describe("invite links", () => {
  it("opens one chat, and stops when it is replaced or runs out", async () => {
    const first = await makeLink(db, mari.me);
    expect(await readLink(db, mari.me, first.code)).toBeNull();
    expect(await readLink(db, liis.me, first.code)).toMatchObject({
      name: "Mari Tamm",
      email: "",
    });
    const a = await acceptLink(db, liis.me, first.code);
    const b = await acceptLink(db, liis.me, first.code);
    expect(a.channelId).toBe(b.channelId);

    const second = await makeLink(db, mari.me);
    await expect(acceptLink(db, siim.me, first.code)).rejects.toThrow(
      "does not work",
    );
    await db
      .update(personalLink)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(personalLink.userId, mari.me.userId));
    await expect(readLink(db, siim.me, second.code)).rejects.toThrow(
      "does not work",
    );
  });
});

describe("a deleted account", () => {
  it("leaves no working link and no open invite behind", async () => {
    const kadri = person("Kadri Mets");
    await db.execute(
      sql`insert into auth.users (id, email, name, email_verified_at) values (${kadri.me.userId}, ${kadri.account.email}, ${kadri.name}, now())`,
    );
    const { code } = await makeLink(db, kadri.me);
    await acceptLink(db, liis.me, code);
    const { id } = await createGroup(db, kadri.me, {
      name: "Choir",
      userIds: [liis.me.userId],
    });
    expect(await receivedInvites(db, liis.me)).toHaveLength(1);
    await db.execute(sql`delete from auth.users where id = ${kadri.me.userId}`);
    try {
      expect(await receivedInvites(db, liis.me)).toEqual([]);
      await expect(
        answerInvite(db, liis.me, { channelId: id, answer: "accept" }),
      ).rejects.toThrow("not open any more");
      await expect(readLink(db, siim.me, code)).rejects.toThrow(
        "does not work",
      );
      await expect(acceptLink(db, siim.me, code)).rejects.toThrow(
        "does not work",
      );
    } finally {
      await db.delete(channel).where(eq(channel.createdBy, kadri.me.userId));
      await db
        .delete(personalLink)
        .where(eq(personalLink.userId, kadri.me.userId));
    }
  });
});

describe("blocking", () => {
  it("stops both sides of a chat and hides it from the one who blocked", async () => {
    const chat = await connect(mari, liis);
    const old = await say(liis, chat, "Hello");
    await block(db, mari.me, liis.me.userId);

    for (const who of [mari, liis]) {
      await expect(say(who, chat, "Hi")).rejects.toThrow("cannot write");
      await expect(
        setReaction(db, who.me, { messageId: old.id, emoji: "👍", on: true }),
      ).rejects.toThrow("cannot write");
      await expect(startCall(db, who.me, { channelId: chat })).rejects.toThrow(
        "cannot write",
      );
    }
    await expect(
      editMessage(db, liis.me, { id: old.id, body: "Changed" }),
    ).rejects.toThrow("cannot write");
    expect((await personalChats(db, mari.me)).directs).toEqual([]);
    expect((await getChannel(db, mari.me, chat)).blocked).toBe("mine");
    expect((await getChannel(db, liis.me, chat)).blocked).toBe("theirs");

    await unblock(db, mari.me, liis.me.userId);
    await say(liis, chat, "Back");
    expect((await personalChats(db, mari.me)).directs).toHaveLength(1);
  });

  it("closes requests, links and group invites from the blocked person", async () => {
    await requestChat(db, liis.me, liis.account, mari.account.email);
    const [request] = await receivedRequests(db, mari.me, mari.account);
    await answerRequest(db, mari.me, mari.account, {
      id: request!.id,
      answer: "block",
    });
    expect(await receivedRequests(db, mari.me, mari.account)).toEqual([]);
    expect(await sentRequests(db, liis.me)).toHaveLength(1);
    const { code } = await makeLink(db, mari.me);
    await expect(readLink(db, liis.me, code)).rejects.toThrow("does not work");

    await connect(siim, jaan);
    const { id } = await createGroup(db, siim.me, {
      name: "Hike",
      userIds: [jaan.me.userId],
    });
    await block(db, jaan.me, siim.me.userId);
    expect(await receivedInvites(db, jaan.me)).toEqual([]);
    await expect(
      answerInvite(db, jaan.me, { channelId: id, answer: "accept" }),
    ).rejects.toThrow("not open any more");
    await expect(
      inviteToGroup(db, siim.me, { channelId: id, userIds: [jaan.me.userId] }),
    ).rejects.toThrow("only people you have a chat with");
  });

  it("sends no notice to someone who blocked the author in a shared group", async () => {
    const id = await group("Family", mari, [liis, siim]);
    await block(db, liis.me, siim.me.userId);
    await say(siim, id, "@Liis Lepp look");
    expect((await activity(db, liis.me, {})).items).toEqual([]);
    expect((await activity(db, mari.me, {})).items).toHaveLength(1);
  });
});

describe("replies", () => {
  it("quotes a message of the same chat, and never one of another chat", async () => {
    const chat = await connect(mari, liis);
    const asked = await say(liis, chat, "Dinner on Sunday?");
    await say(mari, chat, "Yes", asked.id);
    const newest = async () =>
      (await listMessages(db, liis.me, { channelId: chat })).messages.at(-1);
    expect(await newest()).toMatchObject({
      body: "Yes",
      replyTo: { id: asked.id, body: "Dinner on Sunday?", deleted: false },
    });
    expect((await personalChats(db, liis.me)).directs).toMatchObject([
      { id: chat, last: { authorId: mari.me.userId, body: "Yes" } },
    ]);

    const other = await connect(mari, siim);
    await expect(say(mari, other, "Look", asked.id)).rejects.toThrow(
      "not there any more",
    );
    await expect(
      sendMessage(db, mari.me, {
        channelId: chat,
        body: "In a thread",
        parentId: asked.id,
      }),
    ).rejects.toThrow("cannot answer like this");

    await deleteMessage(db, liis.me, asked.id);
    expect(await newest()).toMatchObject({
      replyTo: { body: "", deleted: true },
    });
  });
});

describe("groups", () => {
  it("takes only people the inviter has a chat with, and only after their yes", async () => {
    await connect(mari, liis);
    await expect(
      createGroup(db, mari.me, { name: "Trip", userIds: [siim.me.userId] }),
    ).rejects.toThrow("only people you have a chat with");
    expect((await personalChats(db, mari.me)).directs).toHaveLength(1);

    const input = {
      id: randomUUID(),
      name: "Trip",
      userIds: [liis.me.userId],
    };
    const { id } = await createGroup(db, mari.me, input);
    expect(await createGroup(db, mari.me, input)).toEqual({ id, invited: [] });
    await say(mari, id, "Tallinn first");
    await expect(getChannel(db, liis.me, id)).rejects.toThrow(
      "No such channel",
    );
    expect(await receivedInvites(db, liis.me)).toMatchObject([
      { name: "Trip", from: { name: "Mari Tamm" } },
    ]);
    await expect(
      answerInvite(db, siim.me, { channelId: id, answer: "accept" }),
    ).rejects.toThrow("not open any more");
    await answerInvite(db, liis.me, { channelId: id, answer: "accept" });
    expect(
      (await listMessages(db, liis.me, { channelId: id })).messages,
    ).toHaveLength(1);
    await expect(getChannel(db, siim.me, id)).rejects.toThrow(
      "No such channel",
    );
  });

  it("shows an open invite only to the person who sent it", async () => {
    const id = await group("Family", mari, [liis]);
    await connect(liis, siim);
    await inviteToGroup(db, liis.me, {
      channelId: id,
      userIds: [siim.me.userId],
    });
    expect((await groupPeople(db, liis.me, id)).invited).toHaveLength(1);
    expect((await groupPeople(db, mari.me, id)).invited).toEqual([]);
  });

  it("closes everything to a person who left, old notices and files too", async () => {
    const id = await group("Family", mari, [liis, siim]);
    const root = await say(liis, id, "Dinner on Sunday?");
    await say(mari, id, "@Liis Lepp yes", root.id);
    const file = await savedFile(mari, id, root.id);
    expect((await activity(db, liis.me, {})).items).toHaveLength(1);
    const cookie = await browser(liis);
    expect(await fileStatus(cookie, file)).toBe(200);

    await leaveGroup(db, liis.me, id);
    expect((await activity(db, liis.me, {})).items).toEqual([]);
    expect(await fileStatus(cookie, file)).toBe(404);
    await expect(getThread(db, liis.me, root.id)).rejects.toThrow();
    await expect(
      editMessage(db, liis.me, { id: root.id, body: "x" }),
    ).rejects.toThrow();

    const heard: LiveEvent[] = [];
    const stop = subscribe(PERSONAL_SPACE, liis.me.userId, (event) =>
      heard.push(event),
    );
    await say(siim, id, "At six", root.id);
    stop();
    expect(heard).toEqual([]);
    const { rows } = await db.execute<{ found: number }>(
      sql`select count(*)::int as found from chat.message where channel_id = ${id} and body = 'At six' and notify @> array[${liis.me.userId}]::uuid[]`,
    );
    expect(rows[0]!.found).toBe(0);
    // The others still see who wrote the old messages.
    expect(
      (await personalNames(db, siim.me)).map((item) => item.name),
    ).toContain("Liis Lepp");
  });

  it("takes no invite from a person who is leaving at the same moment", async () => {
    const id = await group("Family", mari, [liis]);
    await connect(liis, siim);
    let inviting: Promise<unknown> = Promise.resolve();
    await db.transaction(async (tx) => {
      await tx
        .select({ id: channel.id })
        .from(channel)
        .where(eq(channel.id, id))
        .for("update");
      inviting = inviteToGroup(db, liis.me, {
        channelId: id,
        userIds: [siim.me.userId],
      }).catch((error: unknown) => error);
      await new Promise((done) => setTimeout(done, 200));
      await tx.execute(
        sql`delete from chat.channel_member where channel_id = ${id} and user_id = ${liis.me.userId}`,
      );
    });
    expect(await inviting).toBeInstanceOf(Error);
    expect(await receivedInvites(db, siim.me)).toEqual([]);
  });

  it("is deleted with its files when the last person leaves", async () => {
    const id = await group("Family", mari, [liis]);
    const sent = await say(mari, id, "Bye");
    const file = await savedFile(mari, id, sent.id);
    await Promise.all([
      leaveGroup(db, mari.me, id),
      leaveGroup(db, liis.me, id),
    ]);
    expect(await db.select().from(channel).where(eq(channel.id, id))).toEqual(
      [],
    );
    await expect(stat(filePath(file))).rejects.toThrow();
  });
});
