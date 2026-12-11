import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createChannel,
  updateChannel,
} from "~/features/channels/server/service";
import { message } from "~/features/messages/server/schema";
import { listMessages, sendMessage } from "~/features/messages/server/service";
import { isPrivateAddress } from "~/features/webhooks/server/deliver";
import { receiveIncoming } from "~/features/webhooks/server/incoming";
import { webhook, webhookDelivery } from "~/features/webhooks/server/schema";
import {
  createWebhook,
  deleteWebhook,
  listWebhooks,
  testWebhook,
} from "~/features/webhooks/server/service";
import { runDueDeliveries } from "~/features/webhooks/server/worker";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const person = (name: string, isAdmin = false): Actor & { name: string } => ({
  userId: randomUUID(),
  workspaceId,
  isAdmin,
  name,
});
const mari = person("Mari Tamm", true);
const jaan = person("Jaan Kask");

type Received = { headers: Record<string, string>; body: string };
const received: Received[] = [];
let answerStatus = 200;
const receiver = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    received.push({
      headers: request.headers as Record<string, string>,
      body,
    });
    response.writeHead(answerStatus).end("thanks");
  });
});
let receiverUrl = "";

async function waitFor<T>(check: () => Promise<T | undefined> | T | undefined) {
  for (let tries = 0; tries < 100; tries++) {
    const value = await check();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Timed out.");
}

function post(secret: string, body: string, type = "application/json") {
  return receiveIncoming(
    new Request(`http://chat.test/api/hooks/${secret}`, {
      method: "POST",
      headers: { "content-type": type },
      body,
    }),
    secret,
  );
}

const secretOf = (url: string) => url.split("/").pop()!;

beforeAll(async () => {
  await new Promise<void>((resolve) =>
    receiver.listen(0, "127.0.0.1", resolve),
  );
  receiverUrl = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}/hook`;
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, ${"Webhook test"})`,
  );
  for (const who of [mari, jaan]) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${who.userId}, ${`${who.userId}@soroi.test`}, ${who.name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${who.userId}, ${who.isAdmin ? "owner" : "member"})`,
    );
  }
});

afterAll(async () => {
  receiver.close();
  await db.execute(
    sql`delete from chat.channel where workspace_id = ${workspaceId}`,
  );
  await db.execute(
    sql`delete from auth.members where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await db.execute(
    sql`delete from auth.users where id in (${mari.userId}, ${jaan.userId})`,
  );
  await pool.end();
});

describe("incoming webhooks", () => {
  it("posts a Slack payload as a bot with its own name and icon", async () => {
    const room = await createChannel(db, mari, { name: "deploys" });
    const hook = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "incoming",
      name: "CI",
    });
    expect(hook.url).toMatch(/\/api\/hooks\/[\w-]{32}$/);
    const answer = await post(
      secretOf(hook.url),
      JSON.stringify({
        text: "Deployed <https://x.dev|v2> for @Jaan Kask",
        username: "Deploy bot",
        icon_url: "https://example.com/bot.png",
      }),
    );
    expect(answer.status).toBe(200);
    expect(await answer.text()).toBe("ok");
    const { messages } = await listMessages(db, jaan, { channelId: room.id });
    const bot = messages.at(-1)!;
    expect(bot.botName).toBe("Deploy bot");
    expect(bot.botIconUrl).toBe("https://example.com/bot.png");
    expect(bot.authorId).toBe(hook.id);
    expect(bot.body).toBe(`Deployed v2 (https://x.dev) for <@${jaan.userId}>`);
  });

  it("takes the old form payload and uses the webhook name without a username", async () => {
    const room = await createChannel(db, mari, { name: "forms" });
    const hook = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "incoming",
      name: "Uptime",
    });
    const answer = await post(
      secretOf(hook.url),
      `payload=${encodeURIComponent(JSON.stringify({ text: "Site is up" }))}`,
      "application/x-www-form-urlencoded",
    );
    expect(answer.status).toBe(200);
    const [row] = await db
      .select()
      .from(message)
      .where(eq(message.channelId, room.id));
    expect(row!.botName).toBe("Uptime");
  });

  it("answers Slack's error codes", async () => {
    expect((await post("x".repeat(32), '{"text":"a"}')).status).toBe(404);
    const room = await createChannel(db, mari, { name: "errors" });
    const hook = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "incoming",
      name: "Bot",
    });
    const secret = secretOf(hook.url);
    expect(await (await post(secret, "not json")).text()).toBe(
      "invalid_payload",
    );
    expect(await (await post(secret, '{"username":"a"}')).text()).toBe(
      "no_text",
    );
    await updateChannel(db, mari, room.id, { archived: true });
    const archived = await post(secret, '{"text":"a"}');
    expect(archived.status).toBe(410);
    expect(await archived.text()).toBe("channel_is_archived");
  });

  it("lets only the channel's maker and admins set up webhooks", async () => {
    const room = await createChannel(db, mari, { name: "locked" });
    await expect(listWebhooks(db, jaan, room.id)).rejects.toThrow(
      "Only the channel",
    );
    await expect(
      createWebhook(db, jaan, {
        channelId: room.id,
        kind: "incoming",
        name: "x",
      }),
    ).rejects.toThrow("Only the channel");
    const hook = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "incoming",
      name: "x",
    });
    await expect(deleteWebhook(db, jaan, hook.id)).rejects.toThrow(
      "Only the channel",
    );
    await deleteWebhook(db, mari, hook.id);
    expect((await post(secretOf(hook.url), '{"text":"a"}')).status).toBe(404);
  });
});

function verify(secret: string, item: Received) {
  const key = Buffer.from(secret.replace("whsec_", ""), "base64");
  const signed = `${item.headers["webhook-id"]}.${item.headers["webhook-timestamp"]}.${item.body}`;
  const expected = createHmac("sha256", key).update(signed).digest("base64");
  return item.headers["webhook-signature"] === `v1,${expected}`;
}

describe("outgoing webhooks", () => {
  it("sends a signed message.created event for a new message", async () => {
    received.length = 0;
    answerStatus = 200;
    const room = await createChannel(db, mari, { name: "out" });
    const hook = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "outgoing",
      name: "Log",
      url: receiverUrl,
    });
    expect(hook.signingSecret).toMatch(/^whsec_/);
    const sent = await sendMessage(db, jaan, {
      channelId: room.id,
      body: "Hello @Mari Tamm",
    });
    const item = await waitFor(() => received[0]);
    expect(verify(hook.signingSecret!, item)).toBe(true);
    const event = JSON.parse(item.body);
    expect(event.type).toBe("message.created");
    expect(event.data.channel.name).toBe("out");
    expect(event.data.message).toMatchObject({
      id: sent.id,
      text: "Hello @Mari Tamm",
      author: { id: jaan.userId, name: "Jaan Kask" },
    });
    await waitFor(async () => {
      const [row] = await db
        .select()
        .from(webhookDelivery)
        .where(eq(webhookDelivery.webhookId, hook.id));
      return row?.state === "delivered" ? row : undefined;
    });
  });

  it("retries a failed delivery later with the same id", async () => {
    received.length = 0;
    answerStatus = 500;
    const room = await createChannel(db, mari, { name: "retry" });
    const hook = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "outgoing",
      name: "Flaky",
      url: receiverUrl,
    });
    await sendMessage(db, mari, { channelId: room.id, body: "one" });
    const first = await waitFor(async () => {
      const [row] = await db
        .select()
        .from(webhookDelivery)
        .where(eq(webhookDelivery.webhookId, hook.id));
      return row?.attempts === 1 ? row : undefined;
    });
    expect(first.state).toBe("pending");
    expect(first.lastError).toContain("HTTP 500");
    expect(first.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 5_000);

    answerStatus = 200;
    await db
      .update(webhookDelivery)
      .set({ nextAttemptAt: new Date() })
      .where(eq(webhookDelivery.id, first.id));
    await runDueDeliveries(db);
    const [done] = await db
      .select()
      .from(webhookDelivery)
      .where(eq(webhookDelivery.id, first.id));
    expect(done!.state).toBe("delivered");
    expect(done!.attempts).toBe(2);
    expect(received.map((item) => item.headers["webhook-id"])).toEqual([
      first.id,
      first.id,
    ]);
    const [saved] = await db
      .select()
      .from(webhook)
      .where(eq(webhook.id, hook.id));
    expect(saved!.lastStatus).toContain("HTTP 200");
  });

  it("sends no event for a bot post, so a receiver cannot loop", async () => {
    received.length = 0;
    answerStatus = 200;
    const room = await createChannel(db, mari, { name: "loop" });
    await createWebhook(db, mari, {
      channelId: room.id,
      kind: "outgoing",
      name: "Echo",
      url: receiverUrl,
    });
    const incoming = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "incoming",
      name: "Bot",
    });
    await post(secretOf(incoming.url), '{"text":"from a bot"}');
    const rows = await db
      .select()
      .from(webhookDelivery)
      .innerJoin(webhook, eq(webhook.id, webhookDelivery.webhookId))
      .where(eq(webhook.channelId, room.id));
    expect(rows).toHaveLength(0);
  });

  it("pings the receiver on test and posts a test message for an incoming hook", async () => {
    received.length = 0;
    answerStatus = 200;
    const room = await createChannel(db, mari, { name: "tests" });
    const out = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "outgoing",
      name: "Ping",
      url: receiverUrl,
    });
    expect(await testWebhook(db, mari, out.id)).toMatchObject({ ok: true });
    expect(JSON.parse(received[0]!.body).type).toBe("ping");
    const inc = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "incoming",
      name: "Hello",
    });
    expect(await testWebhook(db, mari, inc.id)).toMatchObject({ ok: true });
    const { messages } = await listMessages(db, mari, { channelId: room.id });
    expect(messages.at(-1)!.botName).toBe("Hello");
  });

  it("refuses a URL that is not http", async () => {
    const room = await createChannel(db, mari, { name: "bad-url" });
    await expect(
      createWebhook(db, mari, {
        channelId: room.id,
        kind: "outgoing",
        name: "x",
        url: "ftp://example.com",
      }),
    ).rejects.toThrow("https://");
  });
});

describe("isPrivateAddress", () => {
  it("knows private, loopback and mapped addresses", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.20.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "::1",
      "fd00::1",
      "::ffff:127.0.0.1",
    ])
      expect(isPrivateAddress(address), address).toBe(true);
    for (const address of ["1.1.1.1", "2606:4700::1111"])
      expect(isPrivateAddress(address), address).toBe(false);
  });
});
