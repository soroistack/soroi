import type { BridgeService } from "~/features/bridges/bridge-services";
import type { BotRow, BridgeRow } from "~/features/bridges/server/adapter";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { BRIDGE_SERVICES } from "~/features/bridges/bridge-services";
import { adapterOf } from "~/features/bridges/server/adapters";
import {
  announceLink,
  botOf,
  requireAdmin,
} from "~/features/bridges/server/links";
import { bridge, bridgeBot } from "~/features/bridges/server/schema";
import {
  forgetTelegram,
  telegramCode,
} from "~/features/bridges/server/telegram";
import { readableChannel } from "~/features/channels/server/service";

/** Where a channel's messages also go. Everyone who can read the channel sees it. */
export async function linkedPlaces(
  db: DbOrTx,
  actor: Actor,
  channelId: string,
) {
  await readableChannel(db, actor, channelId);
  return db
    .select({ id: bridge.id, service: bridgeBot.service, name: bridge.name })
    .from(bridge)
    .innerJoin(bridgeBot, eq(bridgeBot.id, bridge.botId))
    .where(eq(bridge.channelId, channelId))
    .orderBy(bridge.createdAt);
}

/** The bots of the workspace and the channel's links, for channel settings. Keys never leave the server. */
export async function bridgeSetup(db: DbOrTx, actor: Actor, channelId: string) {
  requireAdmin(actor);
  await readableChannel(db, actor, channelId);
  const bots = await db
    .select()
    .from(bridgeBot)
    .where(eq(bridgeBot.workspaceId, actor.workspaceId));
  const links = await db
    .select()
    .from(bridge)
    .where(eq(bridge.channelId, channelId));
  return BRIDGE_SERVICES.map((service) => {
    const bot = bots.find((row) => row.service === service);
    const link = links.find((row) => row.botId === bot?.id);
    return {
      service,
      bot: bot ? botView(bot) : null,
      link: link
        ? { id: link.id, name: link.name, lastError: link.lastError }
        : null,
    };
  });
}

function botView(bot: BotRow) {
  return {
    id: bot.id,
    name: bot.name,
    lastError: bot.lastError,
  };
}

export type BridgeSetup = Awaited<ReturnType<typeof bridgeSetup>>[number];

async function readyBot(db: DbOrTx, actor: Actor, service: BridgeService) {
  requireAdmin(actor);
  const bot = await botOf(db, actor.workspaceId, service);
  if (!bot?.externalId)
    throw new TRPCError({ code: "NOT_FOUND", message: "Add the bot first." });
  return bot;
}

export async function newTelegramCode(db: Db, actor: Actor, channelId: string) {
  const bot = await readyBot(db, actor, "telegram");
  const { channel } = await readableChannel(db, actor, channelId);
  if (channel.kind !== "channel" || channel.archivedAt)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This channel cannot be linked.",
    });
  return telegramCode(db, actor, bot, channelId);
}

async function dropLink(db: Db, bot: BotRow, link: BridgeRow) {
  await db.delete(bridge).where(eq(bridge.id, link.id));
  // The link is gone in Chat even when the service does not answer.
  await adapterOf(bot.service)
    .leave({ bot, link })
    .catch(() => undefined);
  announceLink(link);
}

/** Disconnects a channel. Its messages stay on both sides. */
export async function unlinkChannel(db: Db, actor: Actor, linkId: string) {
  requireAdmin(actor);
  const [found] = await db
    .select({ link: bridge, bot: bridgeBot })
    .from(bridge)
    .innerJoin(bridgeBot, eq(bridgeBot.id, bridge.botId))
    .where(
      and(eq(bridge.id, linkId), eq(bridge.workspaceId, actor.workspaceId)),
    );
  if (!found)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such link." });
  await dropLink(db, found.bot, found.link);
}

/** Disconnects every channel of a bot and forgets its keys. */
export async function removeBot(db: Db, actor: Actor, service: BridgeService) {
  requireAdmin(actor);
  const bot = await botOf(db, actor.workspaceId, service);
  if (!bot) return;
  const links = await db.select().from(bridge).where(eq(bridge.botId, bot.id));
  for (const link of links) await dropLink(db, bot, link);
  if (bot.secrets && service === "telegram")
    await forgetTelegram(bot).catch(() => undefined);
  await db.delete(bridgeBot).where(eq(bridgeBot.id, bot.id));
}
