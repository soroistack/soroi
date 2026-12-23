import { randomUUID } from "node:crypto";
import type { CallPerson } from "~/features/calls/server/schema";
import type { Actor } from "~/platform/actor";
import { relayClaimsFromRequest } from "@soroi/mcp";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { call } from "~/features/calls/server/schema";
import { refreshOpenCalls, startCall } from "~/features/calls/server/service";
import { openCalls } from "~/features/calls/server/views";
import {
  createChannel,
  joinChannel,
  leaveChannel,
  ensureDirect,
  openDirect,
} from "~/features/channels/server/service";
import {
  deleteMessage,
  editMessage,
  getMessage,
  listMessages,
} from "~/features/messages/server/service";
import { block, unblock } from "~/features/personal/server/blocks";
import { answerInvite, createGroup } from "~/features/personal/server/groups";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();
const person = (name: string): Actor & { name: string } => ({
  userId: randomUUID(),
  workspaceId,
  isAdmin: false,
  name,
});
const mari = person("Mari Tamm");
const jaan = person("Jaan Kask");
const liis = person("Liis Mets");

// Soroi Meet's side: it takes only Chat's signed requests and tells who is in the calls.
let people: CallPerson[] | "down" = [];
const titles: string[] = [];
// People who left the workspace. Meet refuses requests in their name.
const gone = new Set<string>();
const meet = vi.fn(async (url: string, init: RequestInit) => {
  const claims = relayClaimsFromRequest(
    new Request(url, init),
    env.AUTH_SECRET,
    "meet",
  );
  const known = [workspaceId, PERSONAL_SPACE];
  if (!claims || !known.includes(claims.workspaceId) || gone.has(claims.userId))
    return Response.json({}, { status: 401 });
  if (init.method === "GET")
    return people === "down"
      ? Response.json({}, { status: 503 })
      : Response.json({ people });
  titles.push((JSON.parse(init.body as string) as { title: string }).title);
  return Response.json({
    id: randomUUID(),
    code: `abc-${randomUUID().slice(0, 4)}-xyz`,
  });
});

beforeAll(async () => {
  vi.stubGlobal("fetch", meet);
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Call test')`,
  );
  for (const who of [mari, jaan, liis]) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${who.userId}, ${`${who.userId}@soroi.test`}, ${who.name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${who.userId}, 'member')`,
    );
  }
});

beforeEach(() => {
  people = [];
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await db.execute(
    sql`delete from chat.channel where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await db.execute(
    sql`delete from auth.users where id in (${mari.userId}, ${jaan.userId}, ${liis.userId})`,
  );
  await pool.end();
});

const cardIn = async (who: Actor, channelId: string) =>
  (await listMessages(db, who, { channelId })).messages.at(-1)!;

it("shows a channel's call only to the people in the channel", async () => {
  const room = await createChannel(db, mari, { name: "design" });
  await expect(startCall(db, jaan, { channelId: room.id })).rejects.toThrow(
    "Join the channel first",
  );
  const { link } = await startCall(db, mari, { channelId: room.id });
  expect(titles.at(-1)).toBe("#design");
  const card = await cardIn(mari, room.id);
  expect(card.call).toMatchObject({ link, people: [], endedAt: null });

  expect((await cardIn(jaan, room.id)).call).toBeNull();
  expect((await getMessage(db, jaan, card.id)).call).toBeNull();
  expect(await openCalls(db, jaan)).toEqual([]);
  await joinChannel(db, jaan, room.id);
  expect((await cardIn(jaan, room.id)).call?.link).toBe(link);
});

it("keeps a direct message's call between its two people", async () => {
  const room = await openDirect(db, mari, jaan.userId);
  const { link } = await startCall(db, mari, {
    channelId: room.id,
    title: "Prices",
  });
  const seen = await openCalls(db, jaan);
  expect(seen.find((item) => item.direct)).toMatchObject({
    link,
    title: "Prices",
    startedBy: mari.userId,
    joined: false,
  });
  await expect(startCall(db, liis, { channelId: room.id })).rejects.toThrow(
    "No such channel",
  );
  expect(await openCalls(db, liis)).toEqual([]);
  const notes = await openDirect(db, mari, mari.userId);
  await expect(startCall(db, mari, { channelId: notes.id })).rejects.toThrow(
    "Nobody else",
  );
});

it("runs one call per channel, also when two people start at once", async () => {
  const room = await createChannel(db, mari, { name: "both" });
  await joinChannel(db, jaan, room.id);
  const [a, b] = await Promise.all([
    startCall(db, mari, { channelId: room.id }),
    startCall(db, jaan, { channelId: room.id }),
  ]);
  expect(a.link).toBe(b.link);
  const { messages } = await listMessages(db, mari, { channelId: room.id });
  expect(messages).toHaveLength(1);
});

it("follows who is in the call and ends it with its length", async () => {
  const room = await createChannel(db, mari, { name: "length" });
  await startCall(db, mari, { channelId: room.id });
  const id = (await cardIn(mari, room.id)).id;
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

  people = [{ userId: mari.userId, name: "Mari" }];
  await refreshOpenCalls(db);
  expect((await cardIn(mari, room.id)).call?.people).toEqual(people);

  // Meet is down for a moment: the call goes on.
  await db.update(call).set({ startedAt: ago(20), seenAt: ago(2) });
  people = "down";
  await refreshOpenCalls(db);
  expect((await cardIn(mari, room.id)).call).toMatchObject({
    people: [{ userId: mari.userId }],
    endedAt: null,
  });

  people = [];
  await refreshOpenCalls(db);
  const ended = (await cardIn(mari, room.id)).call!;
  expect(ended).toMatchObject({ link: null, people: [] });
  const minutes =
    (ended.endedAt!.getTime() - ended.startedAt!.getTime()) / 60_000;
  expect(minutes).toBeCloseTo(18, 1);

  await startCall(db, mari, { channelId: room.id });
  const next = await cardIn(mari, room.id);
  expect(next.id).not.toBe(id);
  await deleteMessage(db, mari, next.id);
  expect(
    await db.select().from(call).where(eq(call.messageId, next.id)),
  ).toEqual([]);
});

it("says that Meet is away and posts no card", async () => {
  const room = await createChannel(db, mari, { name: "away" });
  meet.mockRejectedValueOnce(new Error("refused"));
  await expect(startCall(db, mari, { channelId: room.id })).rejects.toThrow(
    "Soroi Meet does not answer",
  );
  expect(
    (await listMessages(db, mari, { channelId: room.id })).messages,
  ).toEqual([]);
});

it("keeps a call running after the person who started it left the workspace", async () => {
  const room = await createChannel(db, mari, { name: "handover" });
  await joinChannel(db, jaan, room.id);
  await startCall(db, mari, { channelId: room.id });
  people = [{ userId: jaan.userId, name: "Jaan" }];
  await refreshOpenCalls(db);
  await db.execute(
    sql`delete from auth.members where workspace_id = ${workspaceId} and user_id = ${mari.userId}`,
  );
  gone.add(mari.userId);
  try {
    const ago = new Date(Date.now() - 20 * 60_000);
    await db
      .update(call)
      .set({ startedAt: ago, seenAt: ago })
      .where(eq(call.channelId, room.id));
    await refreshOpenCalls(db);
    expect((await cardIn(jaan, room.id)).call).toMatchObject({
      people,
      endedAt: null,
    });
  } finally {
    gone.clear();
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${mari.userId}, 'member')`,
    );
  }
});

it("lets nobody edit the card, also after its author left the channel", async () => {
  const room = await createChannel(db, mari, { name: "card" });
  await startCall(db, mari, { channelId: room.id });
  const card = await cardIn(mari, room.id);
  const change = () =>
    editMessage(db, mari, { id: card.id, body: "Something else" });
  await expect(change()).rejects.toThrow("cannot be edited");
  await leaveChannel(db, mari, room.id);
  await expect(change()).rejects.toThrow("cannot be edited");
});

const atHome = (who: Actor): Actor => ({
  ...who,
  workspaceId: PERSONAL_SPACE,
});

it("follows a call in a personal chat, where nobody has a workspace", async () => {
  const room = await ensureDirect(db, atHome(mari), jaan.userId);
  try {
    await startCall(db, atHome(mari), { channelId: room.id });
    people = [{ userId: jaan.userId, name: "Jaan" }];
    await refreshOpenCalls(db);
    expect((await cardIn(atHome(jaan), room.id)).call?.people).toEqual(people);
    people = [];
    await db
      .update(call)
      .set({ seenAt: new Date(Date.now() - 60_000) })
      .where(eq(call.channelId, room.id));
    await refreshOpenCalls(db);
    expect((await cardIn(atHome(jaan), room.id)).call?.endedAt).toBeTruthy();
  } finally {
    await db.execute(sql`delete from chat.channel where id = ${room.id}`);
  }
});

it("does not ring for a call from a blocked person", async () => {
  const chat = await ensureDirect(db, atHome(mari), jaan.userId);
  const { id: groupId } = await createGroup(db, atHome(mari), {
    name: "Hike",
    userIds: [jaan.userId],
  });
  const rings = async (who: Actor) =>
    (await openCalls(db, atHome(who))).filter((item) => item.direct).length;
  try {
    await answerInvite(db, atHome(jaan), {
      channelId: groupId,
      answer: "accept",
    });
    await startCall(db, atHome(mari), { channelId: chat.id });
    await startCall(db, atHome(mari), { channelId: groupId });
    expect(await rings(jaan)).toBe(2);
    await block(db, atHome(jaan), mari.userId);
    expect(await rings(jaan)).toBe(0);
  } finally {
    await unblock(db, atHome(jaan), mari.userId);
    for (const id of [chat.id, groupId])
      await db.execute(sql`delete from chat.channel where id = ${id}`);
  }
});
