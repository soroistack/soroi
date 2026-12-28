import type { BridgeRow } from "~/features/bridges/server/adapter";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { bridge, bridgeBot } from "~/features/bridges/server/schema";
import { channel } from "~/features/channels/server/schema";
import { publish } from "~/features/live/server/live-bus";

export function requireAdmin(actor: Actor) {
  if (!actor.isAdmin)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins of the workspace can connect channels.",
    });
}

export function announceLink(row: { workspaceId: string; channelId: string }) {
  publish({
    workspaceId: row.workspaceId,
    channelId: row.channelId,
    audience: null,
    kind: "channel",
  });
}

export async function linkOf(db: DbOrTx, botId: string, externalId: string) {
  const [row] = await db
    .select()
    .from(bridge)
    .where(and(eq(bridge.botId, botId), eq(bridge.externalId, externalId)));
  return row ?? null;
}

/** Why the channel cannot be linked through this bot, or null when it can. */
export async function linkProblem(
  db: DbOrTx,
  input: Pick<BridgeRow, "workspaceId" | "channelId" | "botId" | "externalId">,
) {
  const [room] = await db
    .select()
    .from(channel)
    .where(
      and(
        eq(channel.id, input.channelId),
        eq(channel.workspaceId, input.workspaceId),
        eq(channel.kind, "channel"),
      ),
    );
  if (!room) return "No such channel.";
  if (room.archivedAt) return "The channel is archived.";
  const [taken] = await db
    .select({ name: bridge.name })
    .from(bridge)
    .where(and(eq(bridge.channelId, room.id), eq(bridge.botId, input.botId)));
  if (taken) return `#${room.name} is linked to ${taken.name} already.`;
  const [other] = await db
    .select({ name: channel.name })
    .from(bridge)
    .innerJoin(channel, eq(channel.id, bridge.channelId))
    .where(
      and(
        eq(bridge.botId, input.botId),
        eq(bridge.externalId, input.externalId),
      ),
    );
  return other ? `It is linked to #${other.name} already.` : null;
}

export async function createLink(db: Db, values: typeof bridge.$inferInsert) {
  const [row] = await db
    .insert(bridge)
    .values(values)
    .onConflictDoNothing()
    .returning();
  if (row) announceLink(row);
  return row ?? null;
}

type BotKeys = {
  name: string;
  externalId: string;
  userId?: string;
  secrets: string;
};

/** Saves a bot whose keys were just checked with the service. New keys of the same bot keep its links. */
export async function saveBot(
  db: Db,
  actor: Actor,
  service: (typeof bridgeBot.$inferSelect)["service"],
  keys: BotKeys,
) {
  const [elsewhere] = await db
    .select({ workspaceId: bridgeBot.workspaceId })
    .from(bridgeBot)
    .where(
      and(
        eq(bridgeBot.service, service),
        eq(bridgeBot.externalId, keys.externalId),
      ),
    );
  if (elsewhere && elsewhere.workspaceId !== actor.workspaceId)
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "Another workspace uses this bot. Make a new bot for this workspace.",
    });
  const old = await botOf(db, actor.workspaceId, service);
  if (old?.externalId && old.externalId !== keys.externalId)
    throw new TRPCError({
      code: "CONFLICT",
      message: `These keys belong to another bot. Remove ${old.name} first.`,
    });
  const [row] = await db
    .insert(bridgeBot)
    .values({
      workspaceId: actor.workspaceId,
      service,
      createdBy: actor.userId,
      ...keys,
    })
    .onConflictDoUpdate({
      target: [bridgeBot.workspaceId, bridgeBot.service],
      set: { ...keys, lastError: null },
    })
    .returning();
  return row!;
}

export async function botOf(
  db: DbOrTx,
  workspaceId: string,
  service: (typeof bridgeBot.$inferSelect)["service"],
) {
  const [row] = await db
    .select()
    .from(bridgeBot)
    .where(
      and(
        eq(bridgeBot.workspaceId, workspaceId),
        eq(bridgeBot.service, service),
      ),
    );
  return row ?? null;
}
