import type { Shape } from "~/features/summary/board";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { meetingTitle } from "~/features/meetings/meeting-input";
import { meeting } from "~/features/meetings/server/schema";
import { memberRole } from "~/features/members/server/members";
import { peopleInRoom } from "~/features/room/server/livekit";
import { MAX_SHAPES } from "~/features/summary/board";
import { call, callLine, person } from "~/features/summary/server/schema";
import { DEFAULT_LANGUAGE } from "~/features/summary/speech";

export type CallRow = typeof call.$inferSelect;
export type Line = Pick<
  typeof callLine.$inferSelect,
  "id" | "speaker" | "text" | "saidAt"
>;

// LiveKit lists a room a moment after the first join.
const JOINING_MS = 2 * 60_000;
// Without an answer from LiveKit, a call this old counts as over.
const LONGEST_CALL_MS = 12 * 3_600_000;

const GONE = "This call was deleted.";

const missing = (message: string) =>
  new TRPCError({ code: "NOT_FOUND", message });

export function callGoesOn(
  row: Pick<CallRow, "seenAt">,
  people: number | null,
  now = Date.now(),
) {
  const age = now - row.seenAt.getTime();
  if (age < JOINING_MS) return true;
  return people === null ? age < LONGEST_CALL_MS : people > 0;
}

// The call someone joins: the one that goes on, or a new one when the room was empty.
export async function joinCall(
  db: DbOrTx,
  meetingId: string,
  settings: PersonSettings,
) {
  const people = await peopleInRoom(meetingId);
  return db.transaction(async (tx) => {
    // Two first people at the same moment must land in the same call.
    await tx
      .select({ id: meeting.id })
      .from(meeting)
      .where(eq(meeting.id, meetingId))
      .for("update");
    const [last] = await tx
      .select()
      .from(call)
      .where(eq(call.meetingId, meetingId))
      .orderBy(desc(call.startedAt))
      .limit(1);
    if (last && callGoesOn(last, people)) {
      const [row] = await tx
        .update(call)
        .set({
          seenAt: new Date(),
          // Someone may have turned it off in this call. That stays.
          ...(settings.always && last.summaryOn === null
            ? { summaryOn: true, language: settings.language }
            : {}),
        })
        .where(eq(call.id, last.id))
        .returning();
      return row!;
    }
    const [row] = await tx
      .insert(call)
      .values({
        meetingId,
        summaryOn: settings.always || null,
        language: settings.language,
      })
      .returning();
    return row!;
  });
}

export async function callById(db: DbOrTx, id: string) {
  const [row] = await db.select().from(call).where(eq(call.id, id));
  if (!row) throw missing(GONE);
  return row;
}

// Only the newest call of a meeting can go on.
export async function callIsLive(db: DbOrTx, row: CallRow) {
  const [newest] = await db
    .select({ id: call.id })
    .from(call)
    .where(eq(call.meetingId, row.meetingId))
    .orderBy(desc(call.startedAt))
    .limit(1);
  return (
    newest?.id === row.id && callGoesOn(row, await peopleInRoom(row.meetingId))
  );
}

export async function addLine(
  db: DbOrTx,
  callId: string,
  line: { speaker: string; text: string },
) {
  const row = await callById(db, callId);
  // A browser may send its last words just after someone turned the summary off.
  if (!row.summaryOn) return;
  await db.insert(callLine).values({ callId, ...line });
}

export async function linesAfter(
  db: DbOrTx,
  callId: string,
  after: number,
  limit: number,
): Promise<Line[]> {
  return db
    .select({
      id: callLine.id,
      speaker: callLine.speaker,
      text: callLine.text,
      saidAt: callLine.saidAt,
    })
    .from(callLine)
    .where(and(eq(callLine.callId, callId), gt(callLine.id, after)))
    .orderBy(asc(callLine.id))
    .limit(limit);
}

// The words are only for the AI. A day is enough to finish a summary after the call.
export async function forgetWords(db: DbOrTx) {
  await db
    .delete(callLine)
    .where(lt(callLine.saidAt, sql`now() - interval '24 hours'`));
}

// Hosts are the people of the meeting's workspace. Guests are not.
export async function isHost(db: DbOrTx, row: CallRow, userId: string) {
  const [found] = await db
    .select({ workspaceId: meeting.workspaceId })
    .from(meeting)
    .where(eq(meeting.id, row.meetingId));
  return (
    found !== undefined &&
    (await memberRole(db, found.workspaceId, userId)) !== null
  );
}

export async function setSummary(
  db: DbOrTx,
  callId: string,
  values: { summaryOn?: boolean; language?: string },
) {
  await db.update(call).set(values).where(eq(call.id, callId));
}

export type Agent = { id: string; name: string };

// One AI writes a call, so two people's agents do not overwrite each other. When it is silent
// for two minutes, another one may go on.
export async function claimCall(db: DbOrTx, callId: string, agent: Agent) {
  const [row] = await db
    .update(call)
    .set({ agentId: agent.id, agentName: agent.name, agentSeenAt: sql`now()` })
    .where(
      and(
        eq(call.id, callId),
        or(
          isNull(call.agentId),
          eq(call.agentId, agent.id),
          lt(call.agentSeenAt, sql`now() - interval '2 minutes'`),
        ),
      ),
    )
    .returning({ id: call.id });
  return row !== undefined;
}

// The AI's name while it works in the call.
export function workingAgent(
  row: Pick<CallRow, "agentName" | "agentSeenAt">,
  now = Date.now(),
) {
  return row.agentSeenAt && now - row.agentSeenAt.getTime() < 2 * 60_000
    ? row.agentName
    : null;
}

export async function writeSummary(
  db: DbOrTx,
  callId: string,
  summary: string,
) {
  await db.update(call).set({ summary }).where(eq(call.id, callId));
}

export async function drawBoard(
  db: DbOrTx,
  callId: string,
  change: { shapes: Shape[]; remove: string[]; clear: boolean },
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ board: call.board })
      .from(call)
      .where(eq(call.id, callId))
      .for("update");
    if (!row) throw missing(GONE);
    const shapes = new Map(
      (change.clear ? [] : (row.board ?? [])).map((shape) => [shape.id, shape]),
    );
    for (const id of change.remove) shapes.delete(id);
    for (const shape of change.shapes) shapes.set(shape.id, shape);
    if (shapes.size > MAX_SHAPES)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `The whiteboard holds ${MAX_SHAPES} shapes at most. Remove some first.`,
      });
    const board = [...shapes.values()];
    await tx.update(call).set({ board }).where(eq(call.id, callId));
    return board;
  });
}

async function ownMeeting(
  db: DbOrTx,
  actor: Actor,
  where: { id: string } | { code: string },
) {
  const [row] = await db
    .select({ id: meeting.id, code: meeting.code, title: meeting.title })
    .from(meeting)
    .where(
      and(
        "id" in where ? eq(meeting.id, where.id) : eq(meeting.code, where.code),
        eq(meeting.workspaceId, actor.workspaceId),
      ),
    );
  if (!row) throw missing("No such meeting.");
  return { ...row, title: meetingTitle(row) };
}

// The calls of a meeting that have a summary or a whiteboard, newest first.
async function writtenCalls(db: DbOrTx, meetingId: string) {
  return db
    .select()
    .from(call)
    .where(
      and(
        eq(call.meetingId, meetingId),
        or(ne(call.summary, ""), isNotNull(call.board)),
      ),
    )
    .orderBy(desc(call.startedAt))
    .limit(30);
}

export async function meetingSummaries(
  db: DbOrTx,
  actor: Actor,
  meetingId: string,
) {
  const found = await ownMeeting(db, actor, { id: meetingId });
  const rows = await writtenCalls(db, found.id);
  return {
    title: found.title,
    calls: rows.map((row) => ({
      id: row.id,
      startedAt: row.startedAt,
      summary: row.summary,
      board: row.board ?? [],
    })),
  };
}

// For an agent of a workspace member: the call it asks for, else the newest one.
export async function callForMember(
  db: DbOrTx,
  actor: Actor,
  code: string,
  callId?: string,
) {
  const found = await ownMeeting(db, actor, { code });
  const [row] = await db
    .select()
    .from(call)
    .where(
      and(
        eq(call.meetingId, found.id),
        callId ? eq(call.id, callId) : undefined,
      ),
    )
    .orderBy(desc(call.startedAt))
    .limit(1);
  if (!row)
    throw missing(
      callId
        ? "This meeting has no such call."
        : "Nobody has joined this meeting yet.",
    );
  const others = (await writtenCalls(db, found.id)).filter(
    (other) => other.id !== row.id,
  );
  return { meeting: found, row, others };
}

export async function deleteCall(db: DbOrTx, actor: Actor, callId: string) {
  const row = await callById(db, callId);
  await ownMeeting(db, actor, { id: row.meetingId });
  await db.delete(call).where(eq(call.id, callId));
}

export type PersonSettings = { always: boolean; language: string };

export async function settingsOf(
  db: DbOrTx,
  userId: string,
): Promise<PersonSettings | null> {
  const [row] = await db
    .select({ always: person.alwaysSummarize, language: person.language })
    .from(person)
    .where(eq(person.userId, userId));
  return row ?? null;
}

export const NO_SETTINGS: PersonSettings = {
  always: false,
  language: DEFAULT_LANGUAGE,
};

export async function saveSettings(
  db: DbOrTx,
  userId: string,
  settings: PersonSettings,
) {
  const values = {
    alwaysSummarize: settings.always,
    language: settings.language,
  };
  await db
    .insert(person)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: person.userId, set: values });
}
