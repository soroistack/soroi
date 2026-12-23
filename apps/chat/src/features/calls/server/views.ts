import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { appUrl } from "@soroi/suite/urls";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { call } from "~/features/calls/server/schema";
import { channel, channelMember } from "~/features/channels/server/schema";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

type CallRow = typeof call.$inferSelect;

function view(row: CallRow) {
  return {
    title: row.title,
    // Only a running call has a link to join.
    link: row.endedAt ? null : appUrl("meet", SOROI_DOMAIN, `/${row.code}`),
    people: row.people,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
  };
}

export type CallView = ReturnType<typeof view>;

// Every read of a call joins the person's own membership. Anyone in the workspace may read
// a channel, but only the people in it see its calls.
const mine = (actor: Actor) =>
  and(
    eq(channelMember.channelId, call.channelId),
    eq(channelMember.userId, actor.userId),
  );

export async function callsOfMessages(
  db: DbOrTx,
  actor: Actor,
  messageIds: string[],
) {
  if (!messageIds.length) return new Map<string, CallView>();
  const rows = await db
    .select({ call })
    .from(call)
    .innerJoin(channelMember, mine(actor))
    .where(inArray(call.messageId, messageIds));
  return new Map(rows.map((row) => [row.call.messageId, view(row.call)]));
}

/** The running calls in the person's channels and direct messages. */
export async function openCalls(db: DbOrTx, actor: Actor) {
  const rows = await db
    .select({
      call,
      kind: channel.kind,
      joined: sql<boolean>`${actor.userId}::uuid = any(${call.joined})`,
    })
    .from(call)
    .innerJoin(channelMember, mine(actor))
    .innerJoin(channel, eq(channel.id, call.channelId))
    .where(and(eq(call.workspaceId, actor.workspaceId), isNull(call.endedAt)));
  return rows.map((row) => ({
    ...view(row.call),
    messageId: row.call.messageId,
    channelId: row.call.channelId,
    startedBy: row.call.startedBy,
    direct: row.kind !== "channel",
    joined: row.joined,
  }));
}
