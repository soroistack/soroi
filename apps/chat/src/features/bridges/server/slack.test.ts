import { createServer } from "node:http";
import type { FakeDiscord } from "~/features/bridges/server/fakes/discord";
import type { FakeSlack } from "~/features/bridges/server/fakes/slack";
import type { Actor } from "~/platform/actor";
import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { adapterOf } from "~/features/bridges/server/adapters";
import { closeDiscordGateway } from "~/features/bridges/server/discord-gateway";
import { startFakeDiscord } from "~/features/bridges/server/fakes/discord";
import { listen, readBody } from "~/features/bridges/server/fakes/http";
import { startFakeSlack } from "~/features/bridges/server/fakes/slack";
import {
  settle,
  testWorkspace,
  waitFor,
} from "~/features/bridges/server/fakes/workspace";
import { serveOutsideFile } from "~/features/bridges/server/files";
import { bridgeBot } from "~/features/bridges/server/schema";
import {
  addDiscordBot,
  bridgeSetup,
  linkChannel,
  outsideChannels,
  removeBot,
} from "~/features/bridges/server/service";
import {
  finishSlack,
  installSlack,
  receiveSlack,
  saveSlackKeys,
  startSlack,
} from "~/features/bridges/server/slack";
import { createChannel } from "~/features/channels/server/service";
import {
  deleteMessage,
  editMessage,
  getThread,
  listMessages,
  sendMessage,
} from "~/features/messages/server/service";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const KATI = "U0KATI";

let slack: FakeSlack;
let discord: FakeDiscord;
let space: Awaited<ReturnType<typeof testWorkspace>>;
let mari: Actor;
let jaan: Actor;
let botId: string;
let room: { id: string };
let place: { id: string };
let count = 0;

const app = createServer((request, response) => {
  void (async () => {
    const answer = await receiveSlack(
      new Request(`http://chat.test${request.url}`, {
        method: "POST",
        headers: request.headers as Record<string, string>,
        body: await readBody(request),
      }),
      botId,
    );
    response.writeHead(answer.status).end(await answer.text());
  })();
});

const channelMessages = async () =>
  (await listMessages(db, mari, { channelId: room.id })).messages;
const outside = () =>
  slack.messages.filter((item) => item.channel === place.id);
const setup = async () => (await bridgeSetup(db, mari, room.id))[2]!;

function signedInAs(actor: Actor) {
  vi.spyOn(auth, "user").mockResolvedValue({ id: actor.userId } as never);
  vi.spyOn(auth.workspaces, "current").mockResolvedValue({
    workspace: { id: actor.workspaceId },
    role: actor.isAdmin ? "owner" : "member",
  } as never);
}

/** Follows the browser from Chat to Slack's consent page and back to Chat. */
async function comeBack() {
  const install = await installSlack(botId);
  const consent = await fetch(install.headers.get("location")!, {
    redirect: "manual",
  });
  return new Request(consent.headers.get("location")!);
}

beforeAll(async () => {
  slack = await startFakeSlack();
  discord = await startFakeDiscord();
  env.SLACK_API_URL = slack.url;
  env.DISCORD_API_URL = discord.url;
  slack.setHook(await listen(app));
  slack.addUser(KATI, "Kati Rebane", "https://avatars.slack-edge.com/kati.png");
  space = await testWorkspace(["Mari Tamm", "Jaan Kask"]);
  [mari, jaan] = space.people as [Actor, Actor];
});

beforeEach(async () => {
  place = slack.addChannel(`C${++count}`, `pood-${count}`);
  room = await createChannel(db, mari, { name: `slack-${count}` });
});

afterAll(async () => {
  closeDiscordGateway();
  await space.clean();
  app.close();
  slack.close();
  discord.close();
  await pool.end();
});

describe("connecting", () => {
  it("answers Slack's address check, stores the keys encrypted and connects an admin only", async () => {
    await expect(startSlack(db, jaan)).rejects.toThrow("Only owners");
    await startSlack(db, mari);
    const [row] = await db
      .select()
      .from(bridgeBot)
      .where(eq(bridgeBot.workspaceId, space.workspaceId));
    botId = row!.id;
    const { manifestUrl } = (await setup()).bot!.slack!;
    const manifest = new URL(manifestUrl).searchParams.get("manifest_json")!;
    expect(manifest).toContain(`/api/bridges/slack/${botId}`);

    const check = { type: "url_verification", challenge: "abc" };
    expect(await slack.deliver(check)).toEqual({ status: 200, text: "abc" });
    expect((await slack.say(place.id, KATI, "vara")).answer.status).toBe(401);

    await expect(saveSlackKeys(db, jaan, slack.keys)).rejects.toThrow(
      "Only owners",
    );
    await saveSlackKeys(db, mari, slack.keys);
    expect((await slack.deliver(check, { secret: "wrong" })).status).toBe(401);
    expect(await slack.deliver(check)).toEqual({ status: 200, text: "abc" });

    signedInAs(jaan);
    expect((await installSlack(botId)).status).toBe(403);
    signedInAs(mari);
    const back = await comeBack();
    // Someone else cannot finish what an admin started.
    signedInAs({ ...jaan, isAdmin: true });
    expect((await finishSlack(back)).status).toBe(403);
    signedInAs(mari);
    expect((await finishSlack(back)).status).toBe(200);
    vi.restoreAllMocks();

    const { bot } = await setup();
    expect(bot).toMatchObject({ name: "Puidukoda", slack: null });
    const [saved] = await db
      .select()
      .from(bridgeBot)
      .where(eq(bridgeBot.id, botId));
    expect(saved!.secrets).not.toContain(slack.token);
    expect(saved!.secrets).not.toContain(slack.keys.signingSecret);
  });
});

describe("a linked channel", () => {
  beforeEach(() =>
    linkChannel(db, mari, {
      channelId: room.id,
      service: "slack",
      externalId: place.id,
    }),
  );

  it("refuses events with a wrong signature or an old time", async () => {
    const event = {
      type: "message",
      channel: place.id,
      user: KATI,
      text: "forged",
      ts: "1.1",
    };
    const old = Math.floor(Date.now() / 1000) - 600;
    expect((await slack.send(event, { secret: "wrong" })).status).toBe(401);
    expect((await slack.send(event, { time: old })).status).toBe(401);
    expect(await channelMessages()).toHaveLength(0);
  });

  it("takes messages with name, photo and formatting, once", async () => {
    const { message } = await slack.say(
      place.id,
      KATI,
      "*Tere* <@U0KATI> &amp; _kõik_ <https://pood.ee/a?b=1&amp;c=2|pood> `a*b*` <!channel>",
    );
    await slack.send(message);
    const list = await channelMessages();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      botName: "Kati Rebane",
      botIconUrl: "https://avatars.slack-edge.com/kati.png",
      via: "Slack",
      body: "**Tere** @Kati Rebane & _kõik_ [pood](https://pood.ee/a?b=1&c=2) `a*b*` @channel",
    });
  });

  it("syncs edits and deletes from Slack, but no link previews", async () => {
    const { message } = await slack.say(place.id, KATI, "üks");
    await slack.changed({ ...message, text: "preview" });
    expect((await channelMessages())[0]!.body).toBe("üks");
    await slack.edit(message, "kaks");
    expect((await channelMessages())[0]!.body).toBe("kaks");
    await slack.remove(message);
    expect(await channelMessages()).toHaveLength(0);
  });

  it("links files through Chat and gives the token to Slack only", async () => {
    const file = { name: "arve.png", mimetype: "image/png" };
    await slack.say(place.id, KATI, "", {
      subtype: "file_share",
      files: [{ ...file, url_private: `${slack.url}/files/arve.png` }],
    });
    const [message] = await channelMessages();
    expect(message!.body).toMatch(
      /^\[arve\.png\]\(http.+\/api\/bridges\/files\/[0-9a-f-]{36}\/0\)$/,
    );
    const [bot] = await db
      .select()
      .from(bridgeBot)
      .where(eq(bridgeBot.id, botId));
    const open = (ref: string) =>
      adapterOf("slack").openFile(
        { bot: bot!, link: null as never },
        { name: file.name, type: file.mimetype, ref },
        null as never,
      );
    expect((await open(`${slack.url}/files/arve.png`))!.status).toBe(200);
    expect(await open(`${discord.url}/files/arve.png`)).toBeNull();
  });

  it("sends a renewed session back with a file", async () => {
    await slack.say(place.id, KATI, "", {
      files: [
        {
          name: "pilt.png",
          mimetype: "image/png",
          url_private: `${slack.url}/files/pilt.png`,
        },
      ],
    });
    const [message] = await channelMessages();
    vi.spyOn(auth, "withRequest").mockReturnValue({
      user: () => Promise.resolve({ id: mari.userId }),
      workspaces: {
        current: () =>
          Promise.resolve({
            workspace: { id: mari.workspaceId },
            role: "owner",
          }),
      },
      headers: new Headers({ "set-cookie": "soroi=renewed; Path=/" }),
    } as never);
    const answer = await serveOutsideFile(
      new Request("http://chat.test/"),
      /files\/([0-9a-f-]{36})/.exec(message!.body)![1]!,
      "0",
    );
    expect(answer.status).toBe(200);
    expect(answer.headers.getSetCookie()).toEqual(["soroi=renewed; Path=/"]);
  });

  it("posts as the sender, pings nobody and syncs edits and deletes", async () => {
    const sent = await sendMessage(db, jaan, {
      channelId: room.id,
      body: "**Tere** <!channel> & [pood](https://pood.ee)",
    });
    await settle();
    expect(outside()[0]).toMatchObject({
      text: "*Tere* &lt;!channel&gt; &amp; <https://pood.ee|pood>",
      username: "Jaan Kask",
    });
    expect(outside()[0]!.icons!.image_64).toMatch(/\/api\/avatars\/\w+\/JK$/);
    await editMessage(db, jaan, { id: sent.id, body: "teine" });
    await settle();
    expect(outside().map((item) => item.text)).toEqual(["teine"]);
    await deleteMessage(db, jaan, sent.id);
    await settle();
    expect(outside()).toHaveLength(0);
    // Slack told Chat about each of these too. None came back.
    expect(await channelMessages()).toHaveLength(0);
  });

  it("keeps threads together in both directions", async () => {
    const { message } = await slack.say(place.id, KATI, "Kes tuleb?");
    const [root] = await channelMessages();
    await sendMessage(db, jaan, {
      channelId: room.id,
      parentId: root!.id,
      body: "Mina",
    });
    await settle();
    expect(outside()[1]).toMatchObject({ text: "Mina", thread_ts: message.ts });
    await slack.say(place.id, KATI, "Tore", { thread_ts: message.ts });
    const { replies } = await getThread(db, mari, root!.id);
    expect(replies.map((item) => item.body)).toEqual(["Mina", "Tore"]);
  });

  it("passes a message on to the channel's other link, and it ends there", async () => {
    await addDiscordBot(db, mari, discord.token);
    const server = discord.addChannel("pood");
    await linkChannel(db, mari, {
      channelId: room.id,
      service: "discord",
      externalId: server.id,
    });
    await waitFor(() => discord.live.size === 1);
    await slack.say(place.id, KATI, "kõigile");
    await settle();
    const passed = () =>
      discord.messages.filter((item) => item.channel_id === server.id);
    expect(passed()).toMatchObject([
      { content: "kõigile", author: { username: "Kati Rebane (Slack)" } },
    ]);
    await settle();
    expect(outside()).toHaveLength(1);
    expect(await channelMessages()).toHaveLength(1);
    await removeBot(db, mari, "discord");
  });
});

it("offers private channels only when the app is in them", async () => {
  slack.addChannel("G1", "juhtkond", true);
  slack.addChannel("G2", "salajane", true).is_member = false;
  const names = (await outsideChannels(db, mari, "slack")).map(
    (item) => item.name,
  );
  expect(names).toContain("#juhtkond, Puidukoda");
  expect(names).not.toContain("#salajane, Puidukoda");
});

it("revokes the token when the bot is removed", async () => {
  await removeBot(db, mari, "slack");
  const answer = await fetch(`${slack.url}/api/conversations.list`, {
    method: "POST",
    headers: { authorization: `Bearer ${slack.token}` },
  });
  expect(await answer.json()).toEqual({ ok: false, error: "invalid_auth" });
  expect((await setup()).bot).toBeNull();
});
