import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import {
  audienceOf,
  readableChannel,
} from "~/features/channels/server/service";
import {
  customName,
  isReactionShape,
  MAX_REACTIONS,
} from "~/features/emojis/emoji-name";
import { applyReaction } from "~/features/emojis/reaction-list";
import { emojiExists } from "~/features/emojis/server/service";
import { publish } from "~/features/live/server/live-bus";
import { message } from "~/features/messages/server/schema";
import { findMessage } from "~/features/messages/server/service";
import { refuseBlocked } from "~/features/personal/server/blocks";

/**
 * Adds or takes back the person's reaction. Reading the channel is enough; reacting does not join it.
 * The row lock keeps two people reacting at once from losing each other's reaction.
 */
export async function setReaction(
  db: Db,
  actor: Actor,
  input: { messageId: string; emoji: string; on: boolean },
) {
  const emoji = input.emoji.trim();
  if (!isReactionShape(emoji))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "React with one emoji, like 👍 or :party:.",
    });
  const row = await findMessage(db, actor, input.messageId);
  if (row.deletedAt)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such message." });
  const { channel: room } = await readableChannel(db, actor, row.channelId);
  await refuseBlocked(db, actor, room);
  if (room.archivedAt)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The channel is archived.",
    });
  const name = customName(emoji);
  if (input.on && name && !(await emojiExists(db, actor.workspaceId, name)))
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `No emoji :${name}: in this workspace.`,
    });

  const reactions = await db.transaction(async (tx) => {
    const [locked] = await tx
      .select({ reactions: message.reactions })
      .from(message)
      .where(eq(message.id, row.id))
      .for("update");
    const before = locked?.reactions ?? [];
    const next = applyReaction(before, actor.userId, emoji, input.on);
    if (next === before) return before;
    if (next.length > MAX_REACTIONS)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `A message can have up to ${MAX_REACTIONS} different reactions.`,
      });
    await tx
      .update(message)
      .set({ reactions: next })
      .where(eq(message.id, row.id));
    return next;
  });

  publish({
    workspaceId: actor.workspaceId,
    channelId: row.channelId,
    audience: await audienceOf(db, room),
    kind: "message",
    messageId: row.id,
    parentId: row.parentId,
  });
  return reactions;
}
