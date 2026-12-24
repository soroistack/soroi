import type { CallPerson } from "~/features/calls/server/schema";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import {
  createMeetCall,
  peopleInMeetCall,
} from "~/features/calls/server/meet-client";
import { call } from "~/features/calls/server/schema";
import { openCalls } from "~/features/calls/server/views";
import { channel, channelMember } from "~/features/channels/server/schema";
import {
  audienceOf,
  readableChannel,
} from "~/features/channels/server/service";
import { publish } from "~/features/live/server/live-bus";
import { authMember } from "~/features/members/server/auth-tables";
import { displayName, roomPeople } from "~/features/members/server/members";
import { sendMessage } from "~/features/messages/server/service";
import { refuseBlocked } from "~/features/personal/server/blocks";

export type CallRow = typeof call.$inferSelect;

export const MAX_CALL_TITLE = 100;

// A page reload empties a call for a moment, so it ends after 30 quiet seconds.
const EMPTY_MS = 30_000;
// A call that nobody joins, and a call that Meet stops telling about, end by themselves.
const UNUSED_MS = 10 * 60_000;
const LOST_MS = 10 * 60_000;

async function openCallIn(db: DbOrTx, actor: Actor, channelId: string) {
  const calls = await openCalls(db, actor);
  return calls.find((item) => item.channelId === channelId) ?? null;
}

/**
 * Starts a call in a channel or a direct message and posts its card.
 * When one is running there, it returns that one.
 */
export async function startCall(
  db: Db,
  actor: Actor,
  input: { channelId: string; title?: string },
) {
  const { channel: room, member } = await readableChannel(
    db,
    actor,
    input.channelId,
  );
  if (!member)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Join the channel first.",
    });
  if (room.archivedAt)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The channel is archived.",
    });
  await refuseBlocked(db, actor, room);
  const people = await audienceOf(db, room);
  if (people?.length === 1)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Nobody else is here to call.",
    });
  const running = await openCallIn(db, actor, room.id);
  if (running) return { link: running.link! };

  const title = input.title?.trim() ?? "";
  const meetCall = await createMeetCall(
    actor,
    title || (await placeName(db, room, people)),
  ).catch((error: unknown) => {
    console.error("Could not start a call in Soroi Meet", error);
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Soroi Meet does not answer. Try again in a moment.",
    });
  });
  try {
    await sendMessage(db, actor, {
      channelId: room.id,
      body: title ? `Started a call: ${title}` : "Started a call",
      call: { meetId: meetCall.id, code: meetCall.code, title },
    });
  } catch (error) {
    // Someone else started one at the same moment. Everyone goes to that one.
    const other = await openCallIn(db, actor, room.id);
    if (other) return { link: other.link! };
    throw error;
  }
  const started = (await openCallIn(db, actor, room.id))!;
  publish({
    workspaceId: actor.workspaceId,
    channelId: room.id,
    audience: people,
    kind: "call",
  });
  return { link: started.link! };
}

// The title people see in Meet: the channel or group, or both names of a direct message.
async function placeName(
  db: DbOrTx,
  room: Pick<typeof channel.$inferSelect, "name" | "workspaceId">,
  people: string[] | null,
) {
  if (!people) return `#${room.name}`;
  if (room.name) return room.name;
  const members = await roomPeople(db, room, people);
  return members.map(displayName).join(", ").slice(0, MAX_CALL_TITLE);
}

/** What changes in a call when these people are in it now. Null people: Meet did not answer. */
export function nextCallState(
  row: CallRow,
  people: CallPerson[] | null,
  now: Date,
) {
  if (people?.length) {
    const ids = people.flatMap((person) => person.userId ?? []);
    return {
      people,
      joined: [...new Set([...row.joined, ...ids])],
      startedAt: row.startedAt ?? now,
      seenAt: now,
      endedAt: null,
    };
  }
  const quiet = now.getTime() - (row.seenAt ?? row.createdAt).getTime();
  const limit = !row.startedAt ? UNUSED_MS : people ? EMPTY_MS : LOST_MS;
  const ended = quiet > limit;
  return {
    people: people || ended ? [] : row.people,
    joined: row.joined,
    startedAt: row.startedAt,
    seenAt: row.seenAt,
    // The length counts to the last time someone was in the call.
    endedAt: ended ? (row.seenAt ?? now) : null,
  };
}

const peopleKey = (people: CallPerson[]) =>
  people.map((person) => `${person.userId} ${person.name}`).join("\n");

// Meet answers only a member of the workspace, and the person who started the call may have left it.
// A personal chat has no workspace: there Meet answers for anyone Chat asks as.
async function peopleInCall(db: Db, row: CallRow) {
  if (row.workspaceId === PERSONAL_SPACE)
    return peopleInMeetCall(
      { userId: row.startedBy, workspaceId: row.workspaceId },
      row.meetId,
    );
  const [asker] = await db
    .select({ userId: authMember.userId })
    .from(authMember)
    .innerJoin(
      channelMember,
      and(
        eq(channelMember.userId, authMember.userId),
        eq(channelMember.channelId, row.channelId),
      ),
    )
    .where(eq(authMember.workspaceId, row.workspaceId))
    .limit(1);
  if (!asker) return null;
  return peopleInMeetCall(
    { userId: asker.userId, workspaceId: row.workspaceId },
    row.meetId,
  );
}

async function refreshCall(db: Db, row: CallRow) {
  const people = await peopleInCall(db, row).catch((error: unknown) => {
    console.warn("Could not read who is in a call", error);
    return null;
  });
  const next = nextCallState(row, people, new Date());
  const [saved] = await db
    .update(call)
    .set(next)
    .where(and(eq(call.messageId, row.messageId), isNull(call.endedAt)))
    .returning({ messageId: call.messageId });
  const same =
    !next.endedAt &&
    peopleKey(next.people) === peopleKey(row.people) &&
    next.startedAt === row.startedAt;
  if (!saved || same) return;
  const [room] = await db
    .select()
    .from(channel)
    .where(eq(channel.id, row.channelId));
  publish({
    workspaceId: row.workspaceId,
    channelId: row.channelId,
    audience: await audienceOf(db, room!),
    kind: "call",
  });
}

/** Asks Meet about every running call and updates the cards that changed. */
export async function refreshOpenCalls(db: Db) {
  const rows = await db.select().from(call).where(isNull(call.endedAt));
  await Promise.all(rows.map((row) => refreshCall(db, row)));
}
