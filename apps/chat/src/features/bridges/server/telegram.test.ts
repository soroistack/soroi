import { createServer } from "node:http";
import type { FakeTelegram } from "~/features/bridges/server/fakes/telegram";
import type { Actor } from "~/platform/actor";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listen, readBody } from "~/features/bridges/server/fakes/http";
import { startFakeTelegram } from "~/features/bridges/server/fakes/telegram";
import {
  settle,
  testWorkspace,
  waitFor,
} from "~/features/bridges/server/fakes/workspace";
import { serveSharedFile } from "~/features/bridges/server/files";
import { eventBody } from "~/features/bridges/server/http";
import { linkProblem } from "~/features/bridges/server/links";
import { bridgeBot, bridgeJob } from "~/features/bridges/server/schema";
import {
  bridgeSetup,
  linkedPlaces,
  newTelegramCode,
  removeBot,
  unlinkChannel,
} from "~/features/bridges/server/service";
import {
  connectTelegram,
  receiveTelegram,
} from "~/features/bridges/server/telegram";
import { createChannel } from "~/features/channels/server/service";
import { attachment } from "~/features/files/server/schema";
import {
  deleteMessage,
  editMessage,
  getThread,
  listMessages,
  sendMessage,
} from "~/features/messages/server/service";
import { webhookDelivery } from "~/features/webhooks/server/schema";
import {
  createWebhook,
  postFromHook,
} from "~/features/webhooks/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const PEETER = { id: 51, first_name: "Peeter", last_name: "Lepp" };
const names = ["Mari Tamm", "Jaan Kask", "Liis Mets", "Ott Kuusk", "Anu Saar"];
names.push("Rein Pihlak");

let telegram: FakeTelegram;
let space: Awaited<ReturnType<typeof testWorkspace>>;
let mari: Actor;
let jaan: Actor;
let groupId = -1001000;
let group: number;
let room: { id: string };

// The app's own address: Telegram's webhook calls end in the real handler.
const app = createServer((request, response) => {
  void (async () => {
    const answer = await receiveTelegram(
      new Request(`http://chat.test${request.url}`, {
        method: "POST",
        headers: request.headers as Record<string, string>,
        body: await readBody(request),
      }),
      request.url!.split("/").pop()!,
    );
    response.writeHead(answer.status).end();
  })();
});

const channelMessages = async () =>
  (await listMessages(db, mari, { channelId: room.id })).messages;
const groupTexts = () =>
  telegram.messages
    .filter((item) => item.chat.id === group)
    .map((item) => item.html ?? item.text);

beforeAll(async () => {
  telegram = await startFakeTelegram();
  env.TELEGRAM_API_URL = telegram.url;
  env.BASE_URL = await listen(app);
  space = await testWorkspace(names);
  [mari, jaan] = space.people as [Actor, Actor];
  await connectTelegram(db, mari, telegram.token);
});

// Each test gets its own channel, linked to its own group.
beforeEach(async () => {
  group = --groupId;
  telegram.addGroup("Ehitus", group);
  room = await createChannel(db, mari, { name: `site${group}` });
  const { command } = await newTelegramCode(db, mari, room.id);
  await telegram.say(group, PEETER, command);
  telegram.calls.length = 0;
  telegram.messages.length = 0;
});

afterAll(async () => {
  await space.clean();
  app.close();
  telegram.close();
  await pool.end();
});

describe("connecting", () => {
  it("lets only workspace admins connect, also not the channel's maker", async () => {
    const own = await createChannel(db, jaan, { name: "jaans" });
    await expect(connectTelegram(db, jaan, telegram.token)).rejects.toThrow(
      "Only owners and admins",
    );
    await expect(newTelegramCode(db, jaan, own.id)).rejects.toThrow(
      "Only owners and admins",
    );
    await expect(bridgeSetup(db, jaan, own.id)).rejects.toThrow(
      "Only owners and admins",
    );
    const [link] = await linkedPlaces(db, jaan, room.id);
    expect(link).toMatchObject({ service: "telegram", name: "Ehitus" });
    await expect(unlinkChannel(db, jaan, link!.id)).rejects.toThrow(
      "Only owners and admins",
    );
  });

  it("keeps an admin of another workspace out", async () => {
    const other = await testWorkspace(["Kadri Org"]);
    const kadri = other.people[0]!;
    try {
      const [link] = await linkedPlaces(db, mari, room.id);
      for (const attempt of [
        () => linkedPlaces(db, kadri, room.id),
        () => bridgeSetup(db, kadri, room.id),
        () => newTelegramCode(db, kadri, room.id),
        () => unlinkChannel(db, kadri, link!.id),
        // The same bot would take over the first workspace's groups.
        () => connectTelegram(db, kadri, telegram.token),
      ])
        await expect(attempt()).rejects.toThrow();
      expect(
        await linkProblem(db, {
          workspaceId: kadri.workspaceId,
          channelId: room.id,
          botId: crypto.randomUUID(),
          externalId: "1",
        }),
      ).toBe("No such channel.");
      expect(await linkedPlaces(db, mari, room.id)).toHaveLength(1);
    } finally {
      await other.clean();
    }
  });

  it("stores the token encrypted and never returns it", async () => {
    const [bot] = await db
      .select()
      .from(bridgeBot)
      .where(eq(bridgeBot.workspaceId, space.workspaceId));
    expect(bot!.secrets).not.toContain(telegram.token);
    expect(JSON.stringify(await bridgeSetup(db, mari, room.id))).not.toContain(
      telegram.token,
    );
  });

  it("refuses a bot that Telegram hides messages from", async () => {
    telegram.bot.can_read_all_group_messages = false;
    await expect(connectTelegram(db, mari, telegram.token)).rejects.toThrow(
      "/setprivacy",
    );
    telegram.bot.can_read_all_group_messages = true;
  });

  it("uses a code once", async () => {
    const other = telegram.addGroup("Teine", --groupId);
    const free = await createChannel(db, mari, { name: `free${group}` });
    const { command } = await newTelegramCode(db, mari, free.id);
    await telegram.say(other.id, PEETER, command);
    const third = telegram.addGroup("Kolmas", --groupId);
    await telegram.say(third.id, PEETER, command);
    expect(await linkedPlaces(db, mari, free.id)).toMatchObject([
      { name: "Teine" },
    ]);
    expect(telegram.messages.at(-1)!.html).toContain("used or too old");
  });
});

describe("from Telegram", () => {
  it("refuses an update without the secret token", async () => {
    const before = (await channelMessages()).length;
    const message = {
      message_id: 9,
      chat: telegram.groups.get(group),
      from: PEETER,
      text: "forged",
    };
    expect(await telegram.send({ message }, "")).toBe(401);
    expect(await telegram.send({ message }, "wrong")).toBe(401);
    expect(await channelMessages()).toHaveLength(before);
  });

  it("posts with the sender's name and formatting", async () => {
    await telegram.say(group, PEETER, "Tere all, vaata seda", {
      entities: [
        { type: "bold", offset: 0, length: 9 },
        { type: "italic", offset: 5, length: 3 },
        {
          type: "text_link",
          offset: 10,
          length: 5,
          url: "https://ehitus.ee/plaan",
        },
      ],
    });
    const [message] = await channelMessages();
    expect(message).toMatchObject({
      botName: "Peeter Lepp",
      via: "Telegram",
      body: "**Tere _all_,** [vaata](https://ehitus.ee/plaan) seda",
    });
  });

  it("makes one message when the same update comes twice, also at once", async () => {
    const { message } = await telegram.say(group, PEETER, "Kord");
    const answers = await Promise.all([
      telegram.send({ message }),
      telegram.send({ message }),
    ]);
    expect(answers).toEqual([200, 200]);
    expect(await channelMessages()).toHaveLength(1);
  });

  it("never sends a bridged message back, nor to outgoing webhooks", async () => {
    await createWebhook(db, mari, {
      channelId: room.id,
      kind: "outgoing",
      name: "Echo",
      url: "http://127.0.0.1:9/",
    });
    await telegram.say(group, PEETER, "Ainult siit");
    await telegram.say(
      group,
      { id: 9, first_name: "Other bot" },
      "from a bot",
      { from: { id: 9, is_bot: true, first_name: "Other bot" } },
    );
    await settle();
    expect(telegram.calls.map((call) => call.method)).not.toContain(
      "sendMessage",
    );
    expect(await channelMessages()).toHaveLength(1);
    expect(await db.select().from(webhookDelivery)).toHaveLength(0);
  });

  it("takes over edits once and in order", async () => {
    const { message } = await telegram.say(group, PEETER, "Kell 9");
    const old = { ...message, text: "Kell 8", edit_date: message.date + 1 };
    message.edit_date = message.date + 5;
    await telegram.edit(message, "Kell 10");
    await telegram.send({ edited_message: old });
    const [row] = await channelMessages();
    expect(row!.body).toBe("Kell 10");
    expect(row!.editedAt).not.toBeNull();
  });

  it("notifies a named person but never everyone", async () => {
    await telegram.say(group, PEETER, "@Jaan Kask tule siia");
    const [one] = await channelMessages();
    expect(one!.body).toBe(`<@${jaan.userId}> tule siia`);
    await telegram.say(
      group,
      PEETER,
      `${names.map((name) => `@${name}`).join(" ")} <@${jaan.userId}>`,
    );
    const { message } = await telegram.say(group, PEETER, "@here tere");
    await telegram.edit(message, names.map((name) => `@${name}`).join(" "));
    const [, all, edited] = await channelMessages();
    expect(all!.body).not.toMatch(/<@[0-9a-f-]{36}>/);
    expect(edited!.body).not.toMatch(/<@[0-9a-f-]{36}>/);
  });

  it("notifies nobody when a file name holds many names", async () => {
    await telegram.say(group, PEETER, undefined, {
      document: {
        file_id: "doc2",
        file_name: names.map((name) => `@${name}`).join(" "),
      },
    });
    const [row] = await channelMessages();
    expect(row!.body).toContain("Mari Tamm");
    expect(row!.body).not.toMatch(/<@[0-9a-f-]{36}>/);
  });

  it("stops reading an update without a length at the limit", async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 64 * 1024;
        controller.enqueue(new Uint8Array(64 * 1024));
        if (sent >= 16 * 1024 * 1024) controller.close();
      },
    });
    const request = new Request("http://chat.test/", {
      method: "POST",
      body,
      duplex: "half",
    } as RequestInit);
    expect(await eventBody(request)).toBeNull();
    expect(sent).toBeLessThan(2 * 1024 * 1024);
  });

  it("puts files in as links that need a login", async () => {
    await telegram.say(group, PEETER, undefined, {
      caption: "Plaan",
      document: {
        file_id: "doc1",
        file_name: "plaan [v2].pdf",
        mime_type: "application/pdf",
      },
    });
    const [row] = await channelMessages();
    expect(row!.body).toMatch(
      /^Plaan\n\[plaan {2}v2 .pdf\]\(http.*\/api\/bridges\/files\/[0-9a-f-]{36}\/0\)$/,
    );
    expect(row!.body).not.toContain(telegram.token);
  });

  it("follows a group that becomes a supergroup", async () => {
    await telegram.say(group, PEETER, undefined, {
      migrate_to_chat_id: --groupId,
    });
    telegram.addGroup("Ehitus", groupId);
    await telegram.say(groupId, PEETER, "Uues kohas");
    expect((await channelMessages()).at(-1)!.body).toBe("Uues kohas");
  });
});

describe("a group that became a supergroup", () => {
  it("counts its messages from the start, and nothing is lost or mixed up", async () => {
    const { message: old } = await telegram.say(group, PEETER, "Vana");
    const ours = await sendMessage(db, jaan, {
      channelId: room.id,
      body: "Meie vana",
    });
    await settle();
    await telegram.say(group, PEETER, undefined, {
      migrate_to_chat_id: --groupId,
    });
    group = groupId;
    telegram.addGroup("Ehitus", group);
    telegram.countFrom(old.message_id);

    await telegram.say(group, PEETER, "Uus");
    expect((await channelMessages()).at(-1)!.body).toBe("Uus");
    // This one gets the id that "Meie vana" had in the old group.
    await sendMessage(db, jaan, { channelId: room.id, body: "Meie uus" });
    await settle();
    await editMessage(db, jaan, { id: ours.id, body: "Meie vana, muudetud" });
    await sendMessage(db, jaan, {
      channelId: room.id,
      parentId: ours.id,
      body: "Vastus",
    });
    await settle();
    expect(groupTexts()).toEqual([
      "Uus",
      "<b>Jaan Kask:</b> Meie uus",
      "<b>Jaan Kask:</b> Vastus",
    ]);
    expect(
      (await bridgeSetup(db, mari, room.id))[0]!.link!.lastError,
    ).toBeNull();
  });
});

describe("to Telegram", () => {
  it("puts the sender's name first and keeps the formatting", async () => {
    await sendMessage(db, jaan, {
      channelId: room.id,
      body: "**Tere** @Mari Tamm, 3 < 5 & [plaan](https://ehitus.ee/?a=1&b=2)",
    });
    await settle();
    expect(groupTexts()).toEqual([
      '<b>Jaan Kask:</b> <b>Tere</b> @Mari Tamm, 3 &lt; 5 &amp; <a href="https://ehitus.ee/?a=1&amp;b=2">plaan</a>',
    ]);
  });

  it("syncs edits and deletes", async () => {
    const sent = await sendMessage(db, jaan, {
      channelId: room.id,
      body: "esimene",
    });
    await settle();
    await editMessage(db, jaan, { id: sent.id, body: "teine" });
    await settle();
    expect(groupTexts()).toEqual(["<b>Jaan Kask:</b> teine"]);
    await deleteMessage(db, jaan, sent.id);
    await settle();
    expect(groupTexts()).toEqual([]);
  });

  it("splits a long message and shrinks it again", async () => {
    const sent = await sendMessage(db, jaan, {
      channelId: room.id,
      body: "sõna ".repeat(1500),
    });
    await settle();
    expect(groupTexts().length).toBeGreaterThan(1);
    await editMessage(db, jaan, { id: sent.id, body: "lühike" });
    await settle();
    expect(groupTexts()).toEqual(["<b>Jaan Kask:</b> lühike"]);
  });

  it("keeps threads together in both directions", async () => {
    const { message: asked } = await telegram.say(group, PEETER, "Mis kell?");
    const [root] = await channelMessages();
    await sendMessage(db, jaan, {
      channelId: room.id,
      parentId: root!.id,
      body: "Kell 9",
    });
    await settle();
    const reply = telegram.messages.at(-1)!;
    expect(reply.reply_to_message?.message_id).toBe(asked.message_id);
    await telegram.say(group, PEETER, "Aitäh", {
      reply_to_message: { message_id: reply.message_id },
    });
    const thread = await getThread(db, mari, root!.id);
    expect(thread.replies.map((item) => item.body)).toEqual([
      "Kell 9",
      "Aitäh",
    ]);
  });

  it("waits when Telegram asks and keeps the order", async () => {
    telegram.failures.push({
      status: 429,
      body: {
        ok: false,
        error_code: 429,
        description: "Too Many Requests: retry after 1",
        parameters: { retry_after: 0.3 },
      },
    });
    await sendMessage(db, jaan, { channelId: room.id, body: "üks" });
    await sendMessage(db, jaan, { channelId: room.id, body: "kaks" });
    await settle();
    expect(groupTexts()).toEqual([
      "<b>Jaan Kask:</b> üks",
      "<b>Jaan Kask:</b> kaks",
    ]);
  });

  it("shows a lasting problem in settings and goes on", async () => {
    telegram.failures.push({
      status: 403,
      body: {
        ok: false,
        error_code: 403,
        description: "Forbidden: bot was kicked from the supergroup chat",
      },
    });
    await sendMessage(db, jaan, { channelId: room.id, body: "x" });
    await settle();
    const setup = await bridgeSetup(db, mari, room.id);
    expect(setup[0]!.link!.lastError).toContain("bot was kicked");
    expect(await db.select().from(bridgeJob)).toHaveLength(0);
  });

  it("leaves old messages and webhook posts in Chat", async () => {
    const hook = await createWebhook(db, mari, {
      channelId: room.id,
      kind: "incoming",
      name: "CI",
    });
    await postFromHook(db, hook.url.split("/").pop()!, {
      text: "Deployed",
      username: null,
      iconUrl: null,
    });
    const before = await createChannel(db, mari, { name: `old${group}` });
    const old = await sendMessage(db, mari, {
      channelId: before.id,
      body: "enne",
    });
    telegram.addGroup("Hiljem", --groupId);
    const { command } = await newTelegramCode(db, mari, before.id);
    await telegram.say(groupId, PEETER, command);
    telegram.messages.length = 0;
    await editMessage(db, mari, { id: old.id, body: "enne, muudetud" });
    await settle();
    expect(telegram.messages).toHaveLength(0);
  });

  it("shares files by a link that ends with the connection", async () => {
    const id = crypto.randomUUID();
    await db.insert(attachment).values({
      id,
      workspaceId: space.workspaceId,
      channelId: room.id,
      uploaderId: jaan.userId,
      name: "plaan.pdf",
      type: "application/pdf",
      size: 3,
    });
    const { ensureFileFolder, filePath } =
      await import("~/features/files/server/storage");
    const { writeFile } = await import("node:fs/promises");
    await ensureFileFolder(id);
    await writeFile(filePath(id), "abc");
    await sendMessage(db, jaan, {
      channelId: room.id,
      body: "",
      attachmentIds: [id],
    });
    await settle();
    const url = /href="([^"]+)"/.exec(groupTexts()[0]!)![1]!;
    const [link = "", file = "", key = ""] = url
      .split("/api/shared-files/")[1]!
      .split("/");
    const open = await serveSharedFile(link, file, key);
    expect(await open.text()).toBe("abc");
    expect((await serveSharedFile(link, file, "x")).status).toBe(404);
    await unlinkChannel(db, mari, link);
    expect((await serveSharedFile(link, file, key)).status).toBe(404);
  });
});

it("forgets the bot, its keys and its webhook", async () => {
  await removeBot(db, mari, "telegram");
  expect(telegram.hookUrl).toBeNull();
  expect(await linkedPlaces(db, mari, room.id)).toEqual([]);
  await waitFor(async () => !(await bridgeSetup(db, mari, room.id))[0]!.bot);
});
