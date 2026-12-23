import type { Board } from "~/features/notes/board";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  isNotNull,
  or,
  sql,
} from "drizzle-orm";
import { meetingTitle } from "~/features/meetings/meeting-input";
import { meeting } from "~/features/meetings/server/schema";
import { EMPTY_BOARD } from "~/features/notes/board";
import { call, callLine, person } from "~/features/notes/server/schema";
import { peopleInRoom } from "~/features/room/server/livekit";

export type CallRow = typeof call.$inferSelect;
export type Line = Pick<
  typeof callLine.$inferSelect,
  "id" | "speaker" | "text" | "saidAt"
>;

// LiveKit lists a room a moment after the first join.
const JOINING_MS = 2 * 60_000;
// Without an answer from LiveKit, a call this old counts as over.
const LONGEST_CALL_MS = 12 * 3_600_000;

const lineColumns = {
  id: callLine.id,
  speaker: callLine.speaker,
  text: callLine.text,
  saidAt: callLine.saidAt,
};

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
  options: { transcribe: boolean },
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
          ...(options.transcribe ? { transcriptOn: true } : {}),
        })
        .where(eq(call.id, last.id))
        .returning();
      return row!;
    }
    const [row] = await tx
      .insert(call)
      .values({ meetingId, transcriptOn: options.transcribe })
      .returning();
    return row!;
  });
}

export async function callById(db: DbOrTx, id: string) {
  const [row] = await db.select().from(call).where(eq(call.id, id));
  if (!row) throw missing("The notes of this call were deleted.");
  return row;
}

// The newest lines, oldest first.
export async function lastLines(db: DbOrTx, callId: string, limit: number) {
  const rows: Line[] = await db
    .select(lineColumns)
    .from(callLine)
    .where(eq(callLine.callId, callId))
    .orderBy(desc(callLine.id))
    .limit(limit);
  return rows.reverse();
}

export async function linesAfter(
  db: DbOrTx,
  callId: string,
  after: number,
  limit: number,
): Promise<Line[]> {
  return db
    .select(lineColumns)
    .from(callLine)
    .where(and(eq(callLine.callId, callId), gt(callLine.id, after)))
    .orderBy(asc(callLine.id))
    .limit(limit);
}

export async function addLine(
  db: DbOrTx,
  callId: string,
  line: { speaker: string; text: string },
) {
  const row = await callById(db, callId);
  // A browser may send its last words just after someone turned the transcript off.
  if (!row.transcriptOn) return;
  await db.insert(callLine).values({ callId, ...line });
}

export async function setCallSwitch(
  db: DbOrTx,
  callId: string,
  values: { transcriptOn: boolean } | { boardOn: boolean },
) {
  const [row] = await db
    .update(call)
    .set(values)
    .where(eq(call.id, callId))
    .returning({ id: call.id });
  if (!row) throw missing("The notes of this call were deleted.");
}

// Several agents may draw on one board. A write counts only on top of the newest revision.
export async function writeBoard(
  db: DbOrTx,
  callId: string,
  revision: number,
  board: Board,
): Promise<{ ok: true; revision: number } | { ok: false; row: CallRow }> {
  const [row] = await db
    .update(call)
    .set({ board, boardRevision: sql`${call.boardRevision} + 1` })
    .where(
      and(
        eq(call.id, callId),
        eq(call.boardOn, true),
        eq(call.boardRevision, revision),
      ),
    )
    .returning({ revision: call.boardRevision });
  return row
    ? { ok: true, revision: row.revision }
    : { ok: false, row: await callById(db, callId) };
}

const hasNotes = (db: DbOrTx) =>
  or(
    isNotNull(call.board),
    exists(
      db
        .select({ one: sql`1` })
        .from(callLine)
        .where(eq(callLine.callId, call.id)),
    ),
  );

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

// The calls of a meeting that have a transcript or a whiteboard, newest first.
async function callsWithNotes(db: DbOrTx, meetingId: string) {
  return db
    .select()
    .from(call)
    .where(and(eq(call.meetingId, meetingId), hasNotes(db)))
    .orderBy(desc(call.startedAt))
    .limit(30);
}

export async function meetingNotes(
  db: DbOrTx,
  actor: Actor,
  meetingId: string,
) {
  const found = await ownMeeting(db, actor, { id: meetingId });
  const rows = await callsWithNotes(db, found.id);
  const calls = await Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      startedAt: row.startedAt,
      board: row.board ?? EMPTY_BOARD,
      lines: await linesAfter(db, row.id, 0, 5000),
    })),
  );
  return { code: found.code, title: found.title, calls };
}

// For an agent of a workspace member: the call it asks for, else the newest one.
export async function callForMember(
  db: DbOrTx,
  actor: Actor,
  code: string,
  callId?: string,
) {
  const found = await ownMeeting(db, actor, { code });
  const [newest] = await db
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
  if (!newest)
    throw missing(
      callId
        ? "This meeting has no such call."
        : "Nobody has joined this meeting yet.",
    );
  const others = (await callsWithNotes(db, found.id)).filter(
    (row) => row.id !== newest.id,
  );
  return { meeting: found, row: newest, others };
}

export async function meetingOfCall(db: DbOrTx, meetingId: string) {
  const [row] = await db
    .select({ code: meeting.code, title: meeting.title })
    .from(meeting)
    .where(eq(meeting.id, meetingId));
  if (!row) throw missing("This meeting was deleted.");
  return { code: row.code, title: meetingTitle(row) };
}

export async function deleteCall(db: DbOrTx, actor: Actor, callId: string) {
  const row = await callById(db, callId);
  await ownMeeting(db, actor, { id: row.meetingId });
  await db.delete(call).where(eq(call.id, callId));
}

export async function alwaysTranscribes(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ on: person.alwaysTranscribe })
    .from(person)
    .where(eq(person.userId, userId));
  return row?.on ?? false;
}

export async function setAlwaysTranscribe(
  db: DbOrTx,
  userId: string,
  alwaysTranscribe: boolean,
) {
  await db
    .insert(person)
    .values({ userId, alwaysTranscribe })
    .onConflictDoUpdate({ target: person.userId, set: { alwaysTranscribe } });
}
