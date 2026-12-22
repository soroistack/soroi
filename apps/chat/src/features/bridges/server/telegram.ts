import { randomBytes } from "node:crypto";
import type {
  Adapter,
  BotRow,
  BridgeRow,
  OutsideRef,
  Result,
} from "~/features/bridges/server/adapter";
import type { OutsideFile } from "~/features/bridges/server/schema";
import type { TelegramEntity } from "~/features/bridges/server/telegram-text";
import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { callApi, eventBody } from "~/features/bridges/server/http";
import {
  createLink,
  linkOf,
  linkProblem,
  requireAdmin,
  saveBot,
} from "~/features/bridges/server/links";
import {
  editFromOutside,
  postFromOutside,
} from "~/features/bridges/server/outside-messages";
import {
  bridge,
  bridgeBot,
  bridgeCode,
  bridgeMessage,
} from "~/features/bridges/server/schema";
import { safeEqual, seal, unseal } from "~/features/bridges/server/secrets";
import {
  fromTelegram,
  telegramHtml,
  withName,
} from "~/features/bridges/server/telegram-text";
import { channel } from "~/features/channels/server/schema";
import { isWorkspaceAdmin } from "~/features/members/server/members";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const CODE_MINUTES = 30;

type Secrets = { token: string; webhookSecret: string };
const tokenOf = (bot: BotRow) => unseal<Secrets>(bot.secrets!).token;

type Reply<T> = {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  parameters?: { migrate_to_chat_id?: number };
};

async function call<T>(
  token: string,
  method: string,
  input: object = {},
): Promise<Result<T> & { movedTo?: string }> {
  const answer = await callApi(
    "Telegram",
    `${env.TELEGRAM_API_URL}/bot${token}/${method}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!answer.ok) return answer;
  const reply = answer.body as Reply<T> | null;
  if (reply?.ok) return { ok: true, value: reply.result as T };
  const movedTo = reply?.parameters?.migrate_to_chat_id;
  return {
    ok: false,
    permanent: true,
    error:
      reply?.error_code === 401
        ? "Telegram does not accept the bot's token."
        : `Telegram: ${reply?.description ?? `HTTP ${answer.status}`}`,
    ...(movedTo ? { movedTo: String(movedTo) } : {}),
  };
}

// A group that turns into a supergroup gets a new id and counts its messages from 1 again. The old
// message ids get the old group's id in front, so they never match a new message.
async function moveGroup(link: BridgeRow, externalId: string) {
  await db.transaction(async (tx) => {
    const moved = await tx
      .update(bridge)
      .set({ externalId })
      .where(
        and(eq(bridge.id, link.id), eq(bridge.externalId, link.externalId)),
      )
      .returning({ id: bridge.id });
    if (moved.length)
      await tx
        .update(bridgeMessage)
        .set({
          externalId: sql`${`${link.externalId}/`}::text || ${bridgeMessage.externalId}`,
        })
        .where(eq(bridgeMessage.bridgeId, link.id));
  });
}

// Null for a message of the group before it moved. The bot cannot reach it any more.
const messageIdOf = (ref: OutsideRef) =>
  ref.externalId.includes("/") ? null : Number(ref.externalId);

export const telegram: Adapter = {
  dialect: telegramHtml,
  async post({ bot, link }, { text, sender, root }) {
    const replyTo = root && messageIdOf(root);
    const sent = await call<{ message_id: number }>(
      tokenOf(bot),
      "sendMessage",
      {
        chat_id: link.externalId,
        text: withName(sender.name, text),
        parse_mode: "HTML",
        ...(replyTo
          ? {
              reply_parameters: {
                message_id: replyTo,
                allow_sending_without_reply: true,
              },
            }
          : {}),
      },
    );
    if (sent.ok)
      return {
        ok: true,
        value: { externalId: String(sent.value.message_id), threadId: null },
      };
    if (!sent.movedTo) return sent;
    await moveGroup(link, sent.movedTo);
    return { ok: false, error: sent.error, retryAfterMs: 500 };
  },
  async edit({ bot, link }, ref, { text, sender }) {
    const messageId = messageIdOf(ref);
    if (!messageId) return { ok: true, value: null };
    const edited = await call(tokenOf(bot), "editMessageText", {
      chat_id: link.externalId,
      message_id: messageId,
      text: withName(sender.name, text),
      parse_mode: "HTML",
    });
    return edited.ok || edited.error.includes("not modified")
      ? { ok: true, value: null }
      : edited;
  },
  // Telegram lets a bot delete its messages for 48 hours.
  async remove({ bot, link }, ref) {
    const messageId = messageIdOf(ref);
    if (!messageId) return { ok: true, value: null };
    const removed = await call(tokenOf(bot), "deleteMessage", {
      chat_id: link.externalId,
      message_id: messageId,
    });
    return removed.ok || removed.error.includes("not found")
      ? { ok: true, value: null }
      : removed;
  },
  openFile: ({ bot }, file) => download(tokenOf(bot), file.ref),
  async leave({ bot, link }) {
    await call(tokenOf(bot), "leaveChat", { chat_id: link.externalId });
  },
};

// The address of a Telegram file has the bot token in it, so the file goes through Chat.
async function download(token: string, fileId: string) {
  const found = await call<{ file_path?: string }>(token, "getFile", {
    file_id: fileId,
  });
  if (!found.ok || !found.value.file_path) return null;
  const response = await fetch(
    `${env.TELEGRAM_API_URL}/file/bot${token}/${found.value.file_path}`,
    { redirect: "error" },
  ).catch(() => null);
  return response?.ok ? response : null;
}

type PhotoSize = { file_id: string; width: number };

async function profilePhoto(token: string, userId: string) {
  const found = await call<{ photos: PhotoSize[][] }>(
    token,
    "getUserProfilePhotos",
    { user_id: Number(userId), limit: 1 },
  );
  const sizes = found.ok ? (found.value.photos[0] ?? []) : [];
  return sizes.find((size) => size.width >= 128) ?? sizes.at(-1) ?? null;
}

export async function openProfilePhoto(bot: BotRow, userId: string) {
  const token = tokenOf(bot);
  const photo = await profilePhoto(token, userId);
  return photo ? download(token, photo.file_id) : null;
}

// Whether a person has a photo, remembered for an hour, so a busy group does not ask every time.
const photos = new Map<string, { until: number; iconUrl: string | null }>();

async function iconOf(bot: BotRow, userId: number) {
  const key = `${bot.id}/${userId}`;
  const known = photos.get(key);
  if (known && known.until > Date.now()) return known.iconUrl;
  const photo = await profilePhoto(tokenOf(bot), String(userId));
  const iconUrl = photo ? `/api/bridges/avatars/${key}` : null;
  if (photos.size > 5000) photos.clear();
  photos.set(key, { until: Date.now() + 3_600_000, iconUrl });
  return iconUrl;
}

type TelegramFile = { file_id: string; file_name?: string; mime_type?: string };
type TelegramMessage = {
  message_id: number;
  edit_date?: number;
  chat: { id: number; type: string; title?: string };
  from?: {
    id: number;
    is_bot: boolean;
    first_name: string;
    last_name?: string;
  };
  // Set when an admin writes as the group, or for a post of the group's channel.
  sender_chat?: { title?: string };
  text?: string;
  entities?: TelegramEntity[];
  caption?: string;
  caption_entities?: TelegramEntity[];
  reply_to_message?: { message_id: number };
  photo?: PhotoSize[];
  animation?: TelegramFile;
  document?: TelegramFile;
  video?: TelegramFile;
  video_note?: TelegramFile;
  audio?: TelegramFile;
  voice?: TelegramFile;
  sticker?: { emoji?: string };
  migrate_to_chat_id?: number;
};
type Update = {
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
  my_chat_member?: {
    chat: { id: number };
    new_chat_member: { status: string };
  };
};

function filesOf(message: TelegramMessage): OutsideFile[] {
  const photo = message.photo?.at(-1);
  if (photo)
    return [{ name: "photo.jpg", type: "image/jpeg", ref: photo.file_id }];
  const kinds = [
    ["animation", "animation.mp4", "video/mp4"],
    ["document", "file", "application/octet-stream"],
    ["video", "video.mp4", "video/mp4"],
    ["video_note", "video.mp4", "video/mp4"],
    ["audio", "audio.mp3", "audio/mpeg"],
    ["voice", "voice.ogg", "audio/ogg"],
  ] as const;
  for (const [kind, name, type] of kinds) {
    const file = message[kind];
    if (file)
      return [
        {
          name: file.file_name ?? name,
          type: file.mime_type ?? type,
          ref: file.file_id,
        },
      ];
  }
  return [];
}

const textOf = (message: TelegramMessage) =>
  fromTelegram(
    message.text ?? message.caption ?? message.sticker?.emoji ?? "",
    message.entities ?? message.caption_entities,
  );

const answer = (status: number) => new Response(null, { status });

/**
 * POST /api/bridges/telegram/:botId. Telegram sends the secret we gave it in setWebhook with every
 * update. An answer other than 2xx makes it send the update again.
 */
export async function receiveTelegram(request: Request, botId: string) {
  const [bot] = /^[0-9a-f-]{36}$/.test(botId)
    ? await db
        .select()
        .from(bridgeBot)
        .where(and(eq(bridgeBot.id, botId), eq(bridgeBot.service, "telegram")))
    : [];
  if (!bot?.secrets) return answer(404);
  const given = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!safeEqual(given, unseal<Secrets>(bot.secrets).webhookSecret))
    return answer(401);
  const body = await eventBody(request);
  if (body === null) return answer(413);
  let update: Update;
  try {
    update = JSON.parse(body) as Update;
  } catch {
    return answer(400);
  }
  if (update.message) await takeMessage(bot, update.message);
  else if (update.edited_message) await takeEdit(bot, update.edited_message);
  else if (update.my_chat_member) {
    const { chat, new_chat_member: member } = update.my_chat_member;
    if (member.status === "left" || member.status === "kicked")
      await db
        .update(bridge)
        .set({ lastError: "The bot was removed from the Telegram group." })
        .where(
          and(eq(bridge.botId, bot.id), eq(bridge.externalId, String(chat.id))),
        );
  }
  return answer(200);
}

async function takeMessage(bot: BotRow, message: TelegramMessage) {
  const code = /^\/(?:start|link)(?:@\w+)?\s+([\w-]{20,64})$/.exec(
    message.text ?? "",
  );
  if (code) return linkGroup(bot, message, code[1]!);
  const link = await linkOf(db, bot.id, String(message.chat.id));
  if (!link) return;
  if (message.migrate_to_chat_id)
    return moveGroup(link, String(message.migrate_to_chat_id));
  const { from, sender_chat: as } = message;
  // Only what people write crosses, so two bridges can never answer each other.
  if (!from || (from.is_bot && !as)) return;
  await postFromOutside(db, link, {
    externalId: String(message.message_id),
    replyTo: message.reply_to_message
      ? String(message.reply_to_message.message_id)
      : null,
    text: textOf(message),
    author: {
      name:
        as?.title ??
        [from.first_name, from.last_name].filter(Boolean).join(" "),
      iconUrl: as ? null : await iconOf(bot, from.id),
    },
    files: filesOf(message),
  });
}

async function takeEdit(bot: BotRow, message: TelegramMessage) {
  const link = await linkOf(db, bot.id, String(message.chat.id));
  if (link)
    await editFromOutside(db, link, {
      externalId: String(message.message_id),
      text: textOf(message),
      editedAt: new Date((message.edit_date ?? 0) * 1000),
    });
}

async function linkGroup(bot: BotRow, message: TelegramMessage, code: string) {
  const say = (text: string) =>
    call(tokenOf(bot), "sendMessage", { chat_id: message.chat.id, text });
  const externalId = String(message.chat.id);
  if (!message.chat.type.endsWith("group"))
    return say("Add me to a group and send the code there.");
  const [found] = await db
    .delete(bridgeCode)
    .where(
      and(
        eq(bridgeCode.code, code),
        eq(bridgeCode.botId, bot.id),
        gt(bridgeCode.expiresAt, new Date()),
      ),
    )
    .returning();
  // A second copy of the same update finds the code gone and the group linked.
  if (!found) {
    if (await linkOf(db, bot.id, externalId)) return;
    return say("This code is used or too old. Make a new one in Soroi Chat.");
  }
  if (!(await isWorkspaceAdmin(db, bot.workspaceId, found.createdBy)))
    return say("Only an admin of the Soroi workspace can link this group.");
  const link = {
    workspaceId: bot.workspaceId,
    channelId: found.channelId,
    botId: bot.id,
    externalId,
    name: message.chat.title ?? "Telegram group",
    createdBy: found.createdBy,
  };
  const problem = await linkProblem(db, link);
  if (problem) return say(problem);
  if (!(await createLink(db, link))) return;
  const [room] = await db
    .select({ name: channel.name })
    .from(channel)
    .where(eq(channel.id, found.channelId));
  await say(
    `This group is now linked to #${room?.name} in Soroi Chat. Messages go both ways.`,
  );
}

/** Checks the token, points the bot's webhook at Chat and stores the token encrypted. */
export async function connectTelegram(db: Db, actor: Actor, token: string) {
  requireAdmin(actor);
  const refuse = (message: string) =>
    new TRPCError({ code: "BAD_REQUEST", message });
  if (!/^\d+:[\w-]{30,}$/.test(token))
    throw refuse("This is not a bot token. It looks like 123456:ABC-DEF.");
  const me = await call<{
    id: number;
    username: string;
    can_join_groups?: boolean;
    can_read_all_group_messages?: boolean;
  }>(token, "getMe");
  if (!me.ok) throw refuse(me.error);
  const { username } = me.value;
  if (me.value.can_join_groups === false)
    throw refuse(
      `@${username} cannot join groups. In @BotFather send /setjoingroups, pick the bot, then Enable.`,
    );
  if (!me.value.can_read_all_group_messages)
    throw refuse(
      `Telegram hides group messages from @${username}. In @BotFather send /setprivacy, pick the bot, then Disable. Then try again.`,
    );
  const webhookSecret = randomBytes(32).toString("base64url");
  const bot = await saveBot(db, actor, "telegram", {
    name: `@${username}`,
    externalId: String(me.value.id),
    secrets: seal({ token, webhookSecret } satisfies Secrets),
  });
  const hooked = await call(token, "setWebhook", {
    url: `${env.BASE_URL}/api/bridges/telegram/${bot.id}`,
    secret_token: webhookSecret,
    allowed_updates: ["message", "edited_message", "my_chat_member"],
    // One at a time keeps the messages in order.
    max_connections: 1,
  });
  if (!hooked.ok) {
    await db
      .update(bridgeBot)
      .set({ lastError: hooked.error })
      .where(eq(bridgeBot.id, bot.id));
    throw refuse(hooked.error);
  }
}

/** A one-time code that links the group it is sent in. The address adds the bot to a group and sends it. */
export async function telegramCode(
  db: Db,
  actor: Actor,
  bot: BotRow,
  channelId: string,
) {
  await db.delete(bridgeCode).where(lt(bridgeCode.expiresAt, new Date()));
  const code = randomBytes(18).toString("base64url");
  await db.insert(bridgeCode).values({
    code,
    botId: bot.id,
    channelId,
    createdBy: actor.userId,
    expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
  });
  const username = bot.name!.slice(1);
  return {
    url: `https://t.me/${username}?startgroup=${code}`,
    command: `/link@${username} ${code}`,
  };
}

export async function forgetTelegram(bot: BotRow) {
  await call(tokenOf(bot), "deleteWebhook", { drop_pending_updates: true });
}
