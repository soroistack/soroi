import { createHash, randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createChannel, openDirect } from "~/features/channels/server/service";
import { sendMessage } from "~/features/messages/server/service";
import { pushDevice } from "~/features/push/server/schema";
import { db, pool } from "~/platform/db";
import { appRouter } from "~/platform/root-router";

// Every call in this file comes from Mari's phone, signed in to the first workspace.
const phone = vi.hoisted(() => ({ token: `ch_${"a".repeat(43)}` }));

vi.mock("~/platform/auth", async (original) => {
  const { auth } = await original<typeof import("~/platform/auth")>();
  return {
    auth: auth.withRequest(
      new Request("http://chat.soroi.localhost:3205/api/trpc", {
        headers: { authorization: `Bearer ${phone.token}` },
      }),
    ),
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
const pushToken = "ExponentPushToken[phone-access-1]";
const api = appRouter.createCaller({ db, headers: new Headers() });

beforeAll(async () => {
  for (const id of [workspaceId, elsewhere])
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${id}, 'Phone test')`,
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
      values (${createHash("sha256").update(phone.token).digest("hex")}, ${mari.userId}, ${workspaceId}, 'Chat phone', 'ch_aaaaaa', 'chat')`,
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

it("counts unread messages only in the workspace of its token", async () => {
  for (const id of [workspaceId, elsewhere]) {
    const room = await openDirect(db, actor(jaan.userId, id), mari.userId);
    await sendMessage(db, actor(jaan.userId, id), {
      channelId: room.id,
      body: "Lunch?",
    });
  }
  expect(await api.channels.unreadByWorkspace()).toEqual({ [workspaceId]: 1 });
});

it("stops the notices of this sign-in, also when the app forgot its push token", async () => {
  const devices = () =>
    db.select().from(pushDevice).where(eq(pushDevice.userId, mari.userId));
  await api.push.register({ token: pushToken });
  expect(await devices()).toHaveLength(1);
  await api.push.unregister();
  expect(await devices()).toEqual([]);
});
