import { createHash } from "node:crypto";
import type { FakeDiscord } from "~/features/bridges/server/fakes/discord";
import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  closeDiscordGateway,
  syncDiscordGateway,
} from "~/features/bridges/server/discord-gateway";
import { startFakeDiscord } from "~/features/bridges/server/fakes/discord";
import {
  settle,
  testWorkspace,
  waitFor,
} from "~/features/bridges/server/fakes/workspace";
import { serveOutsideFile } from "~/features/bridges/server/files";
import { bridge, bridgeBot } from "~/features/bridges/server/schema";
import {
  addDiscordBot,
  bridgeSetup,
  linkChannel,
  outsideChannels,
  removeBot,
} from "~/features/bridges/server/service";
import { createChannel } from "~/features/channels/server/service";
import {
  deleteMessage,
  editMessage,
  getThread,
  listMessages,
  sendMessage,
} from "~/features/messages/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const SIIM = {
  id: "190000000000000007",
  username: "siim_k",
  global_name: "Siim Kivi",
  avatar: "a1b2",
};

let discord: FakeDiscord;
let space: Awaited<ReturnType<typeof testWorkspace>>;
let mari: Actor;
let jaan: Actor;
let room: { id: string };
let place: { id: string };
let count = 0;

const channelMessages = async () =>
  (await listMessages(db, mari, { channelId: room.id })).messages;
const outside = () =>
  discord.messages.filter((item) => item.channel_id === place.id);
const until = (length: number) =>
  waitFor(async () => {
    const list = await channelMessages();
    return list.length === length ? list : null;
  });

beforeAll(async () => {
  discord = await startFakeDiscord();
  env.DISCORD_API_URL = discord.url;
  space = await testWorkspace(["Mari Tamm", "Jaan Kask"]);
  [mari, jaan] = space.people as [Actor, Actor];
  await addDiscordBot(db, mari, discord.token);
});

beforeEach(async () => {
  place = discord.addChannel(`klann-${++count}`);
  room = await createChannel(db, mari, { name: `discord-${count}` });
  await linkChannel(db, mari, {
    channelId: room.id,
    service: "discord",
    externalId: place.id,
  });
  await waitFor(() => discord.live.size === 1);
});

afterAll(async () => {
  closeDiscordGateway();
  await space.clean();
  discord.close();
  await pool.end();
});

describe("connecting", () => {
  it("is for admins only and refuses a bot without Message Content", async () => {
    await expect(addDiscordBot(db, jaan, discord.token)).rejects.toThrow(
      "Only owners and admins",
    );
    await expect(outsideChannels(db, jaan, "discord")).rejects.toThrow(
      "Only owners and admins",
    );
    discord.app.flags = 0;
    await expect(addDiscordBot(db, mari, discord.token)).rejects.toThrow(
      "Message Content Intent",
    );
    discord.app.flags = 1 << 19;
    await expect(addDiscordBot(db, mari, "wrong")).rejects.toThrow(
      "does not accept",
    );
  });

  it("stores the channel webhook encrypted and offers a channel once", async () => {
    const [link] = await db
      .select()
      .from(bridge)
      .where(eq(bridge.channelId, room.id));
    const hook = [...discord.hooks.values()].at(-1)!;
    expect(link!.secrets).not.toContain(hook.token);
    const free = await outsideChannels(db, mari, "discord");
    expect(free.map((item) => item.id)).not.toContain(place.id);
  });
});

describe("from Discord", () => {
  it("posts with the name, avatar, formatting and mentions as names", async () => {
    discord.say(place.id, SIIM, "*Tere* <@77> <#" + place.id + "> **kõik**", {
      mentions: [{ id: "77", username: "anu", global_name: "Anu" }],
    });
    const [message] = await until(1);
    expect(message).toMatchObject({
      botName: "Siim Kivi",
      via: "Discord",
      botIconUrl:
        "https://cdn.discordapp.com/avatars/190000000000000007/a1b2.png?size=128",
      body: `_Tere_ @Anu #klann-${count} **kõik**`,
    });
  });

  it("makes one message of an event sent twice and syncs edits and deletes", async () => {
    const said = discord.say(place.id, SIIM, "üks");
    discord.dispatch("MESSAGE_CREATE", said);
    discord.edit(said, "kaks");
    const [message] = await waitFor(async () => {
      const list = await channelMessages();
      return list[0]?.body === "kaks" ? list : null;
    });
    expect(await channelMessages()).toHaveLength(1);
    // A link preview comes as an update without an edit.
    discord.dispatch("MESSAGE_UPDATE", {
      ...said,
      edited_timestamp: null,
      content: "preview",
    });
    discord.remove(said);
    await until(0);
    expect(message!.via).toBe("Discord");
  });

  it("does not take back its own posts", async () => {
    await sendMessage(db, jaan, { channelId: room.id, body: "siit" });
    await settle();
    discord.say(place.id, SIIM, "sealt");
    const list = await until(2);
    expect(list.map((item) => item.body)).toEqual(["siit", "sealt"]);
    expect(outside()).toHaveLength(2);
  });

  it("goes on after a cut connection without a gap or a double", async () => {
    discord.say(place.id, SIIM, "enne");
    await until(1);
    discord.cut();
    discord.say(place.id, SIIM, "vahepeal");
    discord.say(place.id, SIIM, "veel");
    const list = await until(3);
    expect(list.map((item) => item.body)).toEqual(["enne", "vahepeal", "veel"]);
    expect(discord.log.some((item) => item.op === 6)).toBe(true);
  });

  it("fetches what it missed while Chat was down", async () => {
    closeDiscordGateway();
    discord.write(place.id, SIIM, "öösel");
    await syncDiscordGateway(db);
    expect((await until(1))[0]!.body).toBe("öösel");
  });

  it("fetches what it missed also when Chat wrote after it", async () => {
    closeDiscordGateway();
    discord.write(place.id, SIIM, "öösel");
    await sendMessage(db, jaan, { channelId: room.id, body: "hommikul" });
    await settle();
    await syncDiscordGateway(db);
    const list = await until(2);
    expect(list.map((item) => item.body)).toEqual(["hommikul", "öösel"]);
  });

  it("links files through Chat", async () => {
    discord.say(place.id, SIIM, "", {
      attachments: [
        {
          id: "5",
          filename: "kaart.png",
          content_type: "image/png",
          url: `${discord.url}/cdn/kaart.png`,
        },
      ],
    });
    const [message] = await until(1);
    expect(message!.body).toMatch(
      /^\[kaart\.png\]\(http.+\/api\/bridges\/files\/[0-9a-f-]{36}\/0\)$/,
    );
    const open = (headers: Record<string, string>) =>
      serveOutsideFile(
        new Request("http://chat.test/", { headers }),
        /files\/([0-9a-f-]{36})/.exec(message!.body)![1]!,
        "0",
      );
    expect((await open({})).status).toBe(401);

    // A redirect could carry the phone's token to Discord, so the phone gets the file itself.
    const token = `ch_${"d".repeat(43)}`;
    await db.execute(
      sql`insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes)
        values (${createHash("sha256").update(token).digest("hex")}, ${jaan.userId}, ${space.workspaceId}, 'Chat phone', 'ch_dddddd', 'chat')`,
    );
    const answer = await open({ authorization: `Bearer ${token}` });
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toBe("image/png");
  });
});

describe("to Discord", () => {
  it("posts as the sender with an avatar and pings nobody", async () => {
    await sendMessage(db, jaan, {
      channelId: room.id,
      body: "@everyone **tere** 2*3 snake_case <@&5>",
    });
    await settle();
    const [message] = outside();
    expect(message).toMatchObject({
      content: "@everyone **tere** 2\\*3 snake\\_case \\<@&5>",
      allowed_mentions: { parse: [] },
      author: { username: "Jaan Kask" },
    });
    expect(message!.avatar_url).toMatch(/\/api\/avatars\/\w+\/JK$/);
  });

  it("syncs edits and deletes", async () => {
    const sent = await sendMessage(db, jaan, { channelId: room.id, body: "a" });
    await settle();
    await editMessage(db, jaan, { id: sent.id, body: "b" });
    await settle();
    expect(outside()[0]!.content).toBe("b");
    await deleteMessage(db, jaan, sent.id);
    await settle();
    expect(outside()).toHaveLength(0);
  });

  it("puts replies in a Discord thread and reads the thread back", async () => {
    const asked = discord.say(place.id, SIIM, "Kes tuleb?");
    const [root] = await until(1);
    const reply = await sendMessage(db, jaan, {
      channelId: room.id,
      parentId: root!.id,
      body: "Mina",
    });
    await settle();
    const thread = discord.channels.get(asked.id);
    expect(thread).toMatchObject({ name: "Kes tuleb?", parent_id: place.id });
    const inThread = () =>
      discord.messages.filter((item) => item.channel_id === asked.id);
    expect(inThread()[0]!.content).toBe("Mina");
    await editMessage(db, jaan, { id: reply.id, body: "Mina ja Mari" });
    await settle();
    expect(inThread()[0]!.content).toBe("Mina ja Mari");
    discord.say(asked.id, SIIM, "Tore");
    await waitFor(async () => {
      const { replies } = await getThread(db, mari, root!.id);
      return replies.at(-1)?.body === "Tore";
    });
  });
});

it("says why Discord refuses the bot and stops trying", async () => {
  closeDiscordGateway();
  discord.app.flags = 0;
  await syncDiscordGateway(db);
  await waitFor(async () => {
    const [bot] = await db
      .select()
      .from(bridgeBot)
      .where(eq(bridgeBot.workspaceId, space.workspaceId));
    return bot!.lastError?.includes("Message Content Intent");
  });
  discord.app.flags = 1 << 19;
  await removeBot(db, mari, "discord");
  expect(discord.hooks.size).toBe(0);
  expect((await bridgeSetup(db, mari, room.id))[1]!.bot).toBeNull();
});
