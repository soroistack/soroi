import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { channel, channelMember } from "~/features/channels/server/schema";
import { joinedChannels } from "~/features/channels/server/service";
import { attachment } from "~/features/files/server/schema";
import { personalPeople } from "~/features/members/server/members";
import { message } from "~/features/messages/server/schema";
import { personalBlock } from "~/features/personal/server/schema";

/** The people the person blocked. */
export async function blockedPeople(db: DbOrTx, actor: Actor) {
  const rows = await db
    .select({ id: personalBlock.blockedId })
    .from(personalBlock)
    .where(eq(personalBlock.userId, actor.userId));
  return personalPeople(
    db,
    rows.map((row) => row.id),
  );
}

async function lastMessages(db: DbOrTx, channelIds: string[]) {
  const rows = await db
    .selectDistinctOn([message.channelId], {
      channelId: message.channelId,
      authorId: message.authorId,
      body: message.body,
      createdAt: message.createdAt,
      fileName: sql<string | null>`(
        select a.name from ${attachment} a
        where a.message_id = ${message.id} order by a.created_at limit 1)`,
    })
    .from(message)
    .where(
      and(inArray(message.channelId, channelIds), isNull(message.deletedAt)),
    )
    .orderBy(message.channelId, desc(message.seq));
  return new Map(rows.map(({ channelId, ...row }) => [channelId, row]));
}

/**
 * The person's chats and groups with their last message, newest first.
 * A chat with someone they blocked is left out.
 */
export async function personalChats(db: DbOrTx, actor: Actor) {
  const { directs } = await joinedChannels(db, actor);
  const hidden = new Set(
    (await blockedPeople(db, actor)).map((person) => person.userId),
  );
  const lastAt = (row: (typeof directs)[number]) =>
    (row.lastMessageAt ?? row.createdAt).getTime();
  const shown = directs
    .filter((row) => row.kind === "group" || !hidden.has(row.people[0]!))
    .sort((a, b) => lastAt(b) - lastAt(a));
  const last = shown.length
    ? await lastMessages(
        db,
        shown.map((row) => row.id),
      )
    : null;
  return {
    channels: [] as typeof directs,
    directs: shown.map((row) => ({ ...row, last: last?.get(row.id) ?? null })),
  };
}

/** Everyone the person may see by name: people in their chats, and people who wrote there before they left. */
export async function personalNames(db: DbOrTx, actor: Actor) {
  const mine = db
    .select({ id: channelMember.channelId })
    .from(channelMember)
    .innerJoin(channel, eq(channel.id, channelMember.channelId))
    .where(
      and(
        eq(channelMember.userId, actor.userId),
        eq(channel.workspaceId, actor.workspaceId),
      ),
    );
  const members = await db
    .selectDistinct({ id: channelMember.userId })
    .from(channelMember)
    .where(inArray(channelMember.channelId, mine));
  const authors = await db
    .selectDistinct({ id: message.authorId })
    .from(message)
    .where(inArray(message.channelId, mine));
  return personalPeople(db, [
    ...new Set([
      actor.userId,
      ...[...members, ...authors].map((row) => row.id),
    ]),
  ]);
}

/** The people the person has a one-to-one chat with, without blocked ones on either side. */
export async function contactIds(db: DbOrTx, actor: Actor) {
  const other = alias(channelMember, "other");
  const rows = await db
    .select({ id: other.userId })
    .from(channelMember)
    .innerJoin(channel, eq(channel.id, channelMember.channelId))
    .innerJoin(
      other,
      and(eq(other.channelId, channel.id), ne(other.userId, actor.userId)),
    )
    .where(
      and(
        eq(channelMember.userId, actor.userId),
        eq(channel.workspaceId, actor.workspaceId),
        eq(channel.kind, "direct"),
        sql`not exists (select 1 from ${personalBlock} b
          where (b.user_id = ${actor.userId} and b.blocked_id = ${other.userId})
             or (b.blocked_id = ${actor.userId} and b.user_id = ${other.userId}))`,
      ),
    );
  return rows.map((row) => row.id);
}
