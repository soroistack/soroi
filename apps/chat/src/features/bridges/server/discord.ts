import type {
  Adapter,
  BotRow,
  BridgeRow,
  Failure,
  OutsideRef,
  Result,
} from "~/features/bridges/server/adapter";
import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, or, sql } from "drizzle-orm";
import {
  discordMarkdown,
  fromDiscord,
} from "~/features/bridges/server/discord-text";
import { callApi } from "~/features/bridges/server/http";
import {
  createLink,
  linkOf,
  linkProblem,
  requireAdmin,
  saveBot,
} from "~/features/bridges/server/links";
import {
  deleteFromOutside,
  editFromOutside,
  postFromOutside,
} from "~/features/bridges/server/outside-messages";
import { bridge, bridgeMessage } from "~/features/bridges/server/schema";
import { seal, unseal } from "~/features/bridges/server/secrets";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// View Channels, Read Message History, Manage Webhooks, Create Public Threads.
const PERMISSIONS = (1n << 10n) | (1n << 16n) | (1n << 29n) | (1n << 35n);
// The Message Content switch of a small and of a large bot, in the application's flags.
const MESSAGE_CONTENT = (1 << 18) | (1 << 19);
const UNKNOWN_MESSAGE = 10008;

type Hook = { id: string; token: string };
export const discordToken = (bot: BotRow) =>
  unseal<{ token: string }>(bot.secrets!).token;
const hookOf = (link: BridgeRow) => unseal<Hook>(link.secrets!);

/** One API call. `token` is null for a channel webhook, which has its token in the path. */
export async function callDiscord<T>(
  token: string | null,
  method: string,
  path: string,
  input?: object,
): Promise<{ ok: true; value: T } | (Failure & { code?: number })> {
  const answer = await callApi("Discord", `${env.DISCORD_API_URL}${path}`, {
    method,
    headers: {
      "user-agent": `DiscordBot (${env.BASE_URL}, 1.0)`,
      ...(token ? { authorization: `Bot ${token}` } : {}),
      ...(input ? { "content-type": "application/json" } : {}),
    },
    body: input ? JSON.stringify(input) : undefined,
  });
  if (!answer.ok) return answer;
  if (answer.status < 300) return { ok: true, value: answer.body as T };
  const problem = answer.body as { code?: number; message?: string } | null;
  return {
    ok: false,
    permanent: true,
    code: problem?.code,
    error:
      answer.status === 401 && token
        ? "Discord does not accept the bot's token."
        : `Discord: ${problem?.message ?? `HTTP ${answer.status}`}`,
  };
}

// Discord refuses webhook names with these. A hidden character keeps the name readable.
function senderName(name: string) {
  const clean = name
    .replace(/[@#:`]/g, " ")
    .replace(/(dis)(cord)|(cl)(yde)/gi, "$1$3\u{200b}$2$4")
    .trim()
    .slice(0, 80);
  return /^(everyone|here)?$/i.test(clean) ? `${clean || "Someone"}.` : clean;
}

// Names in the text never ping anyone in Discord.
const noPings = { allowed_mentions: { parse: [] } };

const messagePath = (link: BridgeRow, ref: OutsideRef) => {
  const { id, token } = hookOf(link);
  const thread = ref.threadId ? `?thread_id=${ref.threadId}` : "";
  return `/webhooks/${id}/${token}/messages/${ref.externalId}${thread}`;
};

const gone = (result: { ok: boolean; code?: number }) =>
  !result.ok && result.code === UNKNOWN_MESSAGE;

export const discord: Adapter = {
  dialect: discordMarkdown,
  async post({ bot, link }, { text, sender, root }) {
    const { id, token } = hookOf(link);
    const send = async (threadId: string | null) => {
      const sent = await callDiscord<{ id: string }>(
        null,
        "POST",
        `/webhooks/${id}/${token}?wait=true${threadId ? `&thread_id=${threadId}` : ""}`,
        {
          content: text,
          username: senderName(sender.name),
          avatar_url: sender.iconUrl,
          ...noPings,
        },
      );
      return sent.ok
        ? {
            ok: true as const,
            value: { externalId: sent.value.id, threadId },
          }
        : sent;
    };
    if (!root) return send(null);
    // The thread of a message has the id of the message. It does not exist before the first reply.
    const threadId = root.threadId ?? root.externalId;
    const sent = await send(threadId);
    if (sent.ok || !sent.permanent) return sent;
    const made = await callDiscord(
      discordToken(bot),
      "POST",
      `/channels/${link.externalId}/messages/${root.externalId}/threads`,
      {
        name: root.title.split("\n")[0]!.trim().slice(0, 80) || "Thread",
        auto_archive_duration: 1440,
      },
    );
    return send(made.ok ? threadId : null);
  },
  async edit({ link }, ref, { text }) {
    const edited = await callDiscord(null, "PATCH", messagePath(link, ref), {
      content: text,
      ...noPings,
    });
    return edited.ok || gone(edited) ? { ok: true, value: null } : edited;
  },
  async remove({ link }, ref) {
    const removed = await callDiscord(null, "DELETE", messagePath(link, ref));
    return removed.ok || gone(removed) ? { ok: true, value: null } : removed;
  },
  // Discord's file addresses stop working after a while, so each click asks for a new one.
  async openFile({ bot, link }, file, ref) {
    const found = await callDiscord<DiscordMessage>(
      discordToken(bot),
      "GET",
      `/channels/${ref.threadId ?? link.externalId}/messages/${ref.externalId}`,
    );
    const url = found.ok
      ? found.value.attachments.find((item) => item.id === file.ref)?.url
      : null;
    return url
      ? new Response(null, { status: 302, headers: { location: url } })
      : null;
  },
  async leave({ link }) {
    const { id, token } = hookOf(link);
    await callDiscord(null, "DELETE", `/webhooks/${id}/${token}`);
  },
};

type DiscordUser = {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
  bot?: boolean;
};
export type DiscordMessage = {
  id: string;
  channel_id: string;
  // 0 is a message and 19 a reply. The others are notes, like "Peeter pinned a message".
  type: number;
  author?: DiscordUser;
  member?: { nick?: string | null };
  content: string;
  edited_timestamp?: string | null;
  mentions: (DiscordUser & { member?: { nick?: string | null } })[];
  attachments: {
    id: string;
    filename: string;
    content_type?: string;
    url: string;
  }[];
  sticker_items?: { name: string }[];
  webhook_id?: string;
  message_reference?: { message_id?: string; channel_id?: string };
};

const nameOf = (user: DiscordUser, nick?: string | null) =>
  nick || user.global_name || user.username;

function iconOf(user: DiscordUser) {
  return user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
    : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(user.id) >> 22n) % 6n)}.png`;
}

/** The link a message belongs to. A thread counts when it grew from a message Chat knows. */
async function placeOf(bot: BotRow, channelId: string) {
  const link = await linkOf(db, bot.id, channelId);
  if (link) return { link, threadId: null };
  const [thread] = await db
    .select({ link: bridge })
    .from(bridgeMessage)
    .innerJoin(bridge, eq(bridge.id, bridgeMessage.bridgeId))
    .where(
      and(
        eq(bridge.botId, bot.id),
        or(
          eq(bridgeMessage.externalId, channelId),
          eq(bridgeMessage.threadId, channelId),
        ),
      ),
    )
    .limit(1);
  return thread ? { link: thread.link, threadId: channelId } : null;
}

const channelNames = new Map<string, string>();

async function textOf(bot: BotRow, message: DiscordMessage) {
  for (const [, id] of message.content.matchAll(/<#(\d+)>/g)) {
    if (channelNames.has(id!)) continue;
    const found = await callDiscord<{ name: string }>(
      discordToken(bot),
      "GET",
      `/channels/${id}`,
    );
    if (found.ok) channelNames.set(id!, found.value.name);
  }
  const text = fromDiscord(message.content, {
    users: new Map(
      message.mentions.map((user) => [
        user.id,
        nameOf(user, user.member?.nick),
      ]),
    ),
    channels: channelNames,
  });
  const stickers = (message.sticker_items ?? []).map(
    (sticker) => `Sticker: ${sticker.name}`,
  );
  return [text, ...stickers].filter(Boolean).join("\n");
}

// Only what people write crosses. Our own posts come back here as webhook messages and stop.
const byPerson = (message: DiscordMessage) =>
  message.author &&
  !message.author.bot &&
  !message.webhook_id &&
  (message.type === 0 || message.type === 19);

export async function takeDiscordMessage(bot: BotRow, message: DiscordMessage) {
  if (!byPerson(message)) return;
  const place = await placeOf(bot, message.channel_id);
  if (!place) return;
  const author = message.author!;
  await postFromOutside(db, place.link, {
    externalId: message.id,
    threadId: place.threadId,
    replyTo: message.message_reference?.message_id,
    text: await textOf(bot, message),
    author: {
      name: nameOf(author, message.member?.nick),
      iconUrl: iconOf(author),
    },
    files: message.attachments.map((file) => ({
      name: file.filename,
      type: file.content_type ?? "application/octet-stream",
      ref: file.id,
    })),
  });
}

export async function takeDiscordEdit(bot: BotRow, message: DiscordMessage) {
  // Discord also sends this when it adds a link preview. Then nobody edited anything.
  if (!byPerson(message) || !message.edited_timestamp) return;
  const place = await placeOf(bot, message.channel_id);
  if (place)
    await editFromOutside(db, place.link, {
      externalId: message.id,
      text: await textOf(bot, message),
      editedAt: new Date(message.edited_timestamp),
    });
}

export async function takeDiscordDelete(
  bot: BotRow,
  channelId: string,
  ids: string[],
) {
  const place = await placeOf(bot, channelId);
  if (!place) return;
  for (const id of ids) await deleteFromOutside(db, place.link, id);
}

const DISCORD_EPOCH = 1420070400000n;

/** Fetches what people wrote while Chat was not connected. Known messages are skipped by their id. */
export async function catchUpDiscord(bot: BotRow) {
  const links = await db.select().from(bridge).where(eq(bridge.botId, bot.id));
  for (const link of links) {
    const [newest] = await db
      .select({ id: bridgeMessage.externalId })
      .from(bridgeMessage)
      .where(
        and(
          eq(bridgeMessage.bridgeId, link.id),
          // Not Chat's own posts: Chat can post there before it reads what people wrote earlier.
          eq(bridgeMessage.origin, "outside"),
        ),
      )
      .orderBy(desc(sql`${bridgeMessage.externalId}::numeric`))
      .limit(1);
    const after = newest
      ? BigInt(newest.id)
      : (BigInt(link.createdAt.getTime()) - DISCORD_EPOCH) << 22n;
    // Back from the newest message, so many own posts in between do not hide the last ones.
    const missed: DiscordMessage[] = [];
    let before = "";
    for (let page = 0; page < 10; page++) {
      const found = await callDiscord<DiscordMessage[]>(
        discordToken(bot),
        "GET",
        `/channels/${link.externalId}/messages?limit=100${before && `&before=${before}`}`,
      );
      if (!found.ok || !found.value.length) break;
      missed.push(
        ...found.value.filter((message) => BigInt(message.id) > after),
      );
      before = found.value.at(-1)!.id;
      if (BigInt(before) <= after || found.value.length < 100) break;
    }
    for (const message of missed.reverse())
      await takeDiscordMessage(bot, message);
  }
}

const refuse = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

/** Checks the token and the bot's Message Content switch, then stores the token encrypted. */
export async function connectDiscord(db: Db, actor: Actor, token: string) {
  requireAdmin(actor);
  const app = await callDiscord<{ id: string; name: string; flags?: number }>(
    token,
    "GET",
    "/applications/@me",
  );
  if (!app.ok) throw refuse(app.error);
  if (!((app.value.flags ?? 0) & MESSAGE_CONTENT))
    throw refuse(
      "Discord hides the text of messages from this bot. Turn on Message Content Intent on its Bot page and save. Then try again.",
    );
  await saveBot(db, actor, "discord", {
    name: app.value.name,
    externalId: app.value.id,
    secrets: seal({ token }),
  });
}

/** The page where a server's admin lets the bot in. */
export function discordInviteUrl(bot: BotRow) {
  return `https://discord.com/oauth2/authorize?client_id=${bot.externalId}&scope=bot&permissions=${PERMISSIONS}`;
}

export type OutsideChannel = { id: string; name: string };

/** The text channels of every server the bot is in. */
export async function discordChannels(
  bot: BotRow,
): Promise<Result<OutsideChannel[]>> {
  const token = discordToken(bot);
  const guilds = await callDiscord<{ id: string; name: string }[]>(
    token,
    "GET",
    "/users/@me/guilds",
  );
  if (!guilds.ok) return guilds;
  const channels: OutsideChannel[] = [];
  for (const guild of guilds.value) {
    const found = await callDiscord<
      { id: string; name: string; type: number; position?: number }[]
    >(token, "GET", `/guilds/${guild.id}/channels`);
    if (!found.ok) return found;
    channels.push(
      ...found.value
        // Text and announcement channels.
        .filter((item) => item.type === 0 || item.type === 5)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((item) => ({ id: item.id, name: `#${item.name}, ${guild.name}` })),
    );
  }
  return { ok: true, value: channels };
}

export async function linkDiscord(
  db: Db,
  actor: Actor,
  bot: BotRow,
  input: { channelId: string; externalId: string },
) {
  const channels = await discordChannels(bot);
  if (!channels.ok) throw refuse(channels.error);
  const place = channels.value.find((item) => item.id === input.externalId);
  if (!place) throw refuse("The bot cannot see this channel.");
  const link = {
    ...input,
    workspaceId: actor.workspaceId,
    botId: bot.id,
    name: place.name,
    createdBy: actor.userId,
  };
  const problem = await linkProblem(db, link);
  if (problem) throw refuse(problem);
  const hook = await callDiscord<Hook>(
    discordToken(bot),
    "POST",
    `/channels/${input.externalId}/webhooks`,
    { name: "Soroi Chat" },
  );
  if (!hook.ok)
    throw refuse(
      `${hook.error}. The bot needs the Manage Webhooks permission in ${place.name}.`,
    );
  const { id, token } = hook.value;
  const row = await createLink(db, { ...link, secrets: seal({ id, token }) });
  if (!row) await callDiscord(null, "DELETE", `/webhooks/${id}/${token}`);
}
