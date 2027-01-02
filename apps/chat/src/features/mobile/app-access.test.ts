import { createHash, randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createChannel, openDirect } from "~/features/channels/server/service";
import { sendMessage } from "~/features/messages/server/service";
import { signOutApp } from "~/features/mobile/sign-out";
import { pushDevice } from "~/features/push/server/schema";
import { db, pool } from "~/platform/db";
import { appRouter } from "~/platform/root-router";

// Every call in this file comes from Mari's app, signed in to the first workspace.
const app = vi.hoisted(() => ({ token: `ch_${"a".repeat(43)}` }));

vi.mock("~/platform/auth", async (original) => {
  const { auth } = await original<typeof import("~/platform/auth")>();
  return {
    get auth() {
      return auth.withRequest(
        new Request("http://chat.soroi.localhost:3205/api/trpc", {
          headers: { authorization: `Bearer ${app.token}` },
        }),
      );
    },
  };
});

const workspaceId = randomUUID();
const elsewhere = randomUUID();
const actor = (userId: string, workspace: string): Actor => ({
  userId,
  workspaceId: workspace,
  isAdmin: false,
});
const mari = actor(randomUUID(), workspaceId);
const jaan = actor(randomUUID(), workspaceId);
const liis = actor(randomUUID(), workspaceId);
const people = [mari, jaan, liis];
const api = appRouter.createCaller({ db, headers: new Headers() });

async function signInToEverything() {
  app.token = `ch_${"e".repeat(43)}`;
  await db.execute(
    sql`insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes)
      values (${createHash("sha256").update(app.token).digest("hex")}, ${mari.userId}, null, 'Chat desktop', 'ch_eeeeee', 'chat')`,
  );
}

const callsTo = (workspace: string) =>
  appRouter.createCaller({
    db,
    headers: new Headers({ "x-workspace-id": workspace }),
  });

beforeAll(async () => {
  for (const id of [workspaceId, elsewhere])
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${id}, 'App test')`,
    );
  for (const { userId } of people) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, 'Tester')`,
    );
    for (const id of [workspaceId, elsewhere])
      await db.execute(
        sql`insert into auth.members (workspace_id, user_id, role) values (${id}, ${userId}, 'member')`,
      );
  }
  await db.execute(
    sql`insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes)
      values (${createHash("sha256").update(app.token).digest("hex")}, ${mari.userId}, ${workspaceId}, 'Chat desktop', 'ch_aaaaaa', 'chat')`,
  );
});

afterAll(async () => {
  for (const id of [workspaceId, elsewhere]) {
    await db.execute(
      sql`delete from chat.push_device where workspace_id = ${id}`,
    );
    await db.execute(sql`delete from chat.channel where workspace_id = ${id}`);
    await db.execute(sql`delete from auth.workspaces where id = ${id}`);
  }
  for (const { userId } of people)
    await db.execute(sql`delete from auth.users where id = ${userId}`);
  await pool.end();
});

it("reads neither other people's direct messages nor other workspaces", async () => {
  const secret = await openDirect(db, jaan, liis.userId);
  const sent = await sendMessage(db, jaan, {
    channelId: secret.id,
    body: "Between us",
  });
  const far = await createChannel(db, actor(jaan.userId, elsewhere), {
    name: "far",
  });
  for (const channelId of [secret.id, far.id]) {
    await expect(api.messages.list({ channelId })).rejects.toThrow(
      "No such channel",
    );
    await expect(
      api.messages.send({ channelId, body: "Hello" }),
    ).rejects.toThrow("No such channel");
  }
  await expect(api.messages.thread({ rootId: sent.id })).rejects.toThrow();
  const pulled = await api.sync.pull({});
  expect(pulled.channels.map((row) => row.id)).not.toContain(secret.id);
  expect(pulled.channels.map((row) => row.id)).not.toContain(far.id);
  expect(pulled.messages.map((row) => row.id)).not.toContain(sent.id);
});

it("counts unread messages only in the workspace of its token, whatever it names", async () => {
  for (const id of [workspaceId, elsewhere]) {
    const room = await openDirect(db, actor(jaan.userId, id), mari.userId);
    await sendMessage(db, actor(jaan.userId, id), {
      channelId: room.id,
      body: "Lunch?",
    });
  }
  expect(await api.channels.unreadByWorkspace()).toEqual({ [workspaceId]: 1 });
  expect(await api.spaces.list()).toEqual([
    { id: workspaceId, name: "App test", unread: 1 },
  ]);
  expect((await callsTo(elsewhere).channels.sidebar()).directs).toEqual(
    (await api.channels.sidebar()).directs,
  );
  await expect(api.personal.channels.sidebar()).rejects.toThrow("Connect");
});

it("stops the notices of this sign-in, also when the app forgot its push token", async () => {
  const devices = () =>
    db.select().from(pushDevice).where(eq(pushDevice.userId, mari.userId));
  await api.push.register({ token: "ExponentPushToken[app-access-1]" });
  expect(await devices()).toHaveLength(1);
  await api.push.unregister();
  expect(await devices()).toEqual([]);
});

it("ends only its own sign-in when the app signs out", async () => {
  await db.execute(
    sql`insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes)
      values (${"f".repeat(64)}, ${mari.userId}, ${workspaceId}, 'Chat phone', 'ch_bbbbbb', 'chat')`,
  );
  expect((await signOutApp()).status).toBe(200);
  const left = await db.execute(
    sql`select name from auth.api_tokens where user_id = ${mari.userId}`,
  );
  expect(left.rows).toEqual([{ name: "Chat phone" }]);
});

it("opens every workspace of the person and their personal chats after a sign-in to everything", async () => {
  await signInToEverything();
  const spaces = await api.spaces.list();
  expect(spaces.map((space) => space.name)).toEqual([
    "Personal",
    "App test",
    "App test",
  ]);
  expect(await api.personal.channels.sidebar()).toEqual({
    channels: [],
    directs: [],
  });
  for (const id of [workspaceId, elsewhere]) {
    const { directs } = await callsTo(id).channels.sidebar();
    expect(directs.map((room) => room.notices)).toEqual([1]);
  }
  const stranger = randomUUID();
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${stranger}, 'Not hers')`,
  );
  for (const call of [api, callsTo(stranger)])
    await expect(call.channels.sidebar()).rejects.toThrow("Pick a workspace");
  await db.execute(sql`delete from auth.workspaces where id = ${stranger}`);
});
