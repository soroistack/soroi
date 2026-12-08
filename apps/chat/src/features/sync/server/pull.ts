import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { channel, channelMember } from "~/features/channels/server/schema";
import { attachment } from "~/features/files/server/schema";
import { message } from "~/features/messages/server/schema";

// A first pull brings this many of the newest messages per joined channel, replies included.
export const FIRST_MESSAGES = 200;

// A cursor is the person, the workspace and the oldest transaction still open at the last pull.
// Rows written from that transaction on come again, so no change is lost; an app may see a row twice.
const CURSOR = /^([0-9a-f-]{36})\.([0-9a-f-]{36})\.(\d{1,20})$/;

export function makeCursor(actor: Actor, xmin: string) {
  return `${actor.userId}.${actor.workspaceId}.${xmin}`;
}

/** The transaction id to read from, or null when the app needs everything again. */
export function readCursor(
  cursor: string | null | undefined,
  actor: Actor,
  xmax: bigint,
) {
  const match = cursor ? CURSOR.exec(cursor) : null;
  if (!match || match[1] !== actor.userId || match[2] !== actor.workspaceId)
    return null;
  // A cursor from the future means the database was restored. Start over.
  return BigInt(match[3]!) > xmax ? null : match[3]!;
}

/**
 * What changed for the person in the workspace since the cursor: channels, their own read state,
 * and messages of the channels they are in. Deleted messages come with `deletedAt` set; nothing is removed.
 * Without a usable cursor it returns `full: true` and the app replaces its copy.
 */
export async function pull(db: Db, actor: Actor, cursor?: string | null) {
  return db.transaction(
    async (tx) => {
      const snapshot = await tx.execute<{ xmin: string; xmax: string }>(
        sql`select pg_snapshot_xmin(pg_current_snapshot())::text as xmin,
                   pg_snapshot_xmax(pg_current_snapshot())::text as xmax`,
      );
      const { xmin, xmax } = snapshot.rows[0]!;
      const since = readCursor(cursor, actor, BigInt(xmax));
      const changed = (column: unknown) =>
        since ? sql`${column} >= ${since}::xid8` : undefined;

      const memberships = await tx
        .select({
          channelId: channelMember.channelId,
          lastReadSeq: channelMember.lastReadSeq,
          joinedAt: channelMember.joinedAt,
        })
        .from(channelMember)
        .innerJoin(channel, eq(channel.id, channelMember.channelId))
        .where(
          and(
            eq(channelMember.userId, actor.userId),
            eq(channel.workspaceId, actor.workspaceId),
          ),
        );
      const joined = memberships.map((row) => row.channelId);

      const channels = await tx
        .select({
          id: channel.id,
          kind: channel.kind,
          name: channel.name,
          topic: channel.topic,
          isDefault: channel.isDefault,
          createdBy: channel.createdBy,
          createdAt: channel.createdAt,
          archivedAt: channel.archivedAt,
          lastMessageAt: channel.lastMessageAt,
          people: sql<string[]>`case when ${channel.kind} = 'direct'
            then string_to_array(${channel.directKey}, ':') else '{}'::text[] end`,
        })
        .from(channel)
        .where(
          and(
            eq(channel.workspaceId, actor.workspaceId),
            joined.length
              ? or(eq(channel.kind, "channel"), inArray(channel.id, joined))
              : eq(channel.kind, "channel"),
            changed(channel.xid),
          ),
        );

      const messages = !joined.length
        ? []
        : since
          ? await tx
              .select()
              .from(message)
              .where(
                and(inArray(message.channelId, joined), changed(message.xid)),
              )
          : await tx
              .select()
              .from(message)
              .where(
                inArray(
                  message.id,
                  sql`(select id from (
                    select id, row_number() over (partition by channel_id order by seq desc) as n
                    from ${message} where channel_id in ${joined}) ranked
                    where n <= ${FIRST_MESSAGES})`,
                ),
              );
      const messageIds = messages.map((row) => row.id);
      const files = messageIds.length
        ? await tx
            .select({
              id: attachment.id,
              messageId: attachment.messageId,
              name: attachment.name,
              type: attachment.type,
              size: attachment.size,
              width: attachment.width,
              height: attachment.height,
            })
            .from(attachment)
            .where(inArray(attachment.messageId, messageIds))
        : [];

      return {
        cursor: makeCursor(actor, xmin),
        full: !since,
        channels,
        memberships,
        messages: messages.map(
          ({ xid: _xid, workspaceId: _ws, notify, ...row }) => ({
            ...row,
            body: row.deletedAt ? "" : row.body,
            noticeForYou: notify.includes(actor.userId),
          }),
        ),
        attachments: files,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
