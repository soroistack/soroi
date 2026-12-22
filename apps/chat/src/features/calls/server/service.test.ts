import { randomUUID } from "node:crypto";
import type { CallPerson } from "~/features/calls/server/schema";
import type { Actor } from "~/platform/actor";
import { relayClaimsFromRequest } from "@soroi/mcp";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { call } from "~/features/calls/server/schema";
import { refreshOpenCalls, startCall } from "~/features/calls/server/service";
import { openCalls } from "~/features/calls/server/views";
import {
  createChannel,
  joinChannel,
  openDirect,
} from "~/features/channels/server/service";
import {
  deleteMessage,
  getMessage,
  listMessages,
} from "~/features/messages/server/service";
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
const meet = vi.fn(async (url: string, init: RequestInit) => {
  const claims = relayClaimsFromRequest(
    new Request(url, init),
    env.AUTH_SECRET,
    "meet",
  );
  if (claims?.workspaceId !== workspaceId)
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
