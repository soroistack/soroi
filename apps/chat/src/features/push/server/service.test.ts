import { randomBytes, randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ensureDefaultChannel,
  markRead,
  openDirect,
} from "~/features/channels/server/service";
import { deleteMessage, sendMessage } from "~/features/messages/server/service";
import { messagePushes, registerDevice } from "~/features/push/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const person = (name: string): Actor & { name: string } => ({
  userId: randomUUID(),
  workspaceId,
  isAdmin: false,
  name,
});
const mari = person("Mari Tamm");
const jaan = person("Jaan Kask");
const liis = person("Liis Lepp");
const everyone = [mari, jaan, liis];
const tokenOf = (who: Actor) =>
  `ExponentPushToken[${who.userId.slice(0, 8)}xx]`;

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Push test')`,
  );
  for (const who of everyone) {
    const apiToken = randomBytes(32).toString("hex");
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${who.userId}, ${`${who.userId}@soroi.test`}, ${who.name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${who.userId}, 'member')`,
    );
    await db.execute(
      sql`insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes) values (${apiToken}, ${who.userId}, ${workspaceId}, 'Chat phone', 'ch_test', 'chat')`,
    );
    await registerDevice(db, who, {
      token: tokenOf(who),
      apiTokenId: apiToken.slice(0, 16),
    });
  }
});

afterAll(async () => {
  await db.execute(
    sql`delete from chat.push_device where workspace_id = ${workspaceId}`,
  );
  await db.execute(
    sql`delete from chat.channel where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  for (const who of everyone)
    await db.execute(sql`delete from auth.users where id = ${who.userId}`);
  await pool.end();
});

describe("messagePushes", () => {
  it("reaches the people a channel message mentions, and nobody else", async () => {
    const general = await ensureDefaultChannel(db, mari);
    const sent = await sendMessage(db, mari, {
      channelId: general.id,
      body: "**Lunch** at 12:30, @Jaan Kask?",
    });
    expect(await messagePushes(db, sent.id)).toMatchObject([
      {
        to: tokenOf(jaan),
        title: "Mari Tamm in #general",
        body: "Lunch at 12:30, @Jaan Kask?",
        data: { channelId: general.id, messageId: sent.id, threadId: null },
      },
    ]);
    const plain = await sendMessage(db, mari, {
      channelId: general.id,
      body: "Never mind.",
    });
    expect(await messagePushes(db, plain.id)).toEqual([]);
  });

  it("reaches the other side of a direct message until they read it", async () => {
    const room = await openDirect(db, mari, liis.userId);
    const sent = await sendMessage(db, mari, {
      channelId: room.id,
      body: "Are you in?",
    });
    expect(await messagePushes(db, sent.id)).toMatchObject([
      { to: tokenOf(liis), title: "Mari Tamm", body: "Are you in?" },
    ]);
    await markRead(db, liis, room.id, sent.seq);
    expect(await messagePushes(db, sent.id)).toEqual([]);
  });

  it("sends no deleted message and nothing to a signed-out phone", async () => {
    const room = await openDirect(db, mari, jaan.userId);
    const gone = await sendMessage(db, mari, {
      channelId: room.id,
      body: "Wrong chat",
    });
    await deleteMessage(db, mari, gone.id);
    expect(await messagePushes(db, gone.id)).toEqual([]);

    await db.execute(
      sql`delete from auth.api_tokens where user_id = ${jaan.userId}`,
    );
    const sent = await sendMessage(db, mari, {
      channelId: room.id,
      body: "Secret",
    });
    expect(await messagePushes(db, sent.id)).toEqual([]);
  });
});
