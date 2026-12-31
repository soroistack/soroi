import { randomBytes } from "node:crypto";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { chatCall } from "~/features/calls/server/schema";
import { newMeetingCode } from "~/features/meetings/code";
import { meetingInput } from "~/features/meetings/meeting-input";
import { meeting } from "~/features/meetings/server/schema";
import { authUser } from "~/features/members/server/auth-tables";
import { peopleInRooms } from "~/features/room/server/livekit";

export type MeetingRow = typeof meeting.$inferSelect;

export type MeetingSummary = Pick<
  MeetingRow,
  "id" | "code" | "title" | "startsAt" | "endsAt" | "lastJoinedAt" | "createdAt"
> & { createdByName: string; inCall: number; hasSummary: boolean };

const summaryColumns = {
  id: meeting.id,
  code: meeting.code,
  title: meeting.title,
  startsAt: meeting.startsAt,
  endsAt: meeting.endsAt,
  lastJoinedAt: meeting.lastJoinedAt,
  createdAt: meeting.createdAt,
  createdByName: sql<string>`coalesce(nullif(trim(${authUser.name}), ''), ${authUser.email}, '')`,
  // The summary feature owns this table. Names in SQL, because its schema imports this one.
  hasSummary: sql<boolean>`exists (select from meet.call c where c.meeting_id = ${meeting.id} and (c.summary <> '' or c.board is not null))`,
};

// The rules in meeting-input.ts, with a message people can read in the form and in MCP.
function valuesOf(input: unknown) {
  const parsed = meetingInput.safeParse(input);
  if (parsed.success) return parsed.data;
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: parsed.error.issues[0]?.message ?? "Check the meeting.",
  });
}

function isUniqueViolation(error: unknown) {
  const cause = (error as { cause?: { code?: string } }).cause ?? error;
  return (cause as { code?: string }).code === "23505";
}

// Planned meetings that have not ended, soonest first, and the other meetings, last used first.
export async function listMeetings(db: DbOrTx, actor: Actor, now = new Date()) {
  const select = () =>
    db
      .select(summaryColumns)
      .from(meeting)
      .leftJoin(authUser, eq(authUser.id, meeting.createdBy));
  const [upcoming, recent] = await Promise.all([
    select()
      .where(
        and(
          eq(meeting.workspaceId, actor.workspaceId),
          gt(meeting.endsAt, now),
        ),
      )
      .orderBy(asc(meeting.startsAt))
      .limit(50),
    select()
      .where(
        and(
          eq(meeting.workspaceId, actor.workspaceId),
          or(isNull(meeting.endsAt), lte(meeting.endsAt, now)),
        ),
      )
      .orderBy(
        desc(sql`coalesce(${meeting.lastJoinedAt}, ${meeting.createdAt})`),
      )
      .limit(30),
  ]);
  const counts = await peopleInRooms(
    [...upcoming, ...recent].map((row) => row.id),
  );
  const withCount = (row: Omit<MeetingSummary, "inCall">): MeetingSummary => ({
    ...row,
    inCall: counts.get(row.id) ?? 0,
  });
  return { upcoming: upcoming.map(withCount), recent: recent.map(withCount) };
}

export async function getMeeting(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .select()
    .from(meeting)
    .where(and(eq(meeting.id, id), eq(meeting.workspaceId, actor.workspaceId)));
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such meeting." });
  return row;
}

export async function createMeeting(
  db: DbOrTx,
  actor: Actor,
  input: unknown,
  id?: string,
): Promise<MeetingRow> {
  const values = valuesOf(input);
  // A clash of two random codes is very unlikely. One more try covers it.
  for (let attempt = 0; ; attempt++) {
    try {
      const [row] = await db
        .insert(meeting)
        .values({
          ...values,
          id,
          workspaceId: actor.workspaceId,
          createdBy: actor.userId,
          code: newMeetingCode((count) => randomBytes(count)),
        })
        .onConflictDoNothing({ target: meeting.id })
        .returning();
      return row ?? (await updateMeeting(db, actor, id!, values));
    } catch (error) {
      if (attempt < 3 && isUniqueViolation(error)) continue;
      throw error;
    }
  }
}

export async function updateMeeting(
  db: DbOrTx,
  actor: Actor,
  id: string,
  input: unknown,
) {
  const values = valuesOf(input);
  const [row] = await db
    .update(meeting)
    .set(values)
    .where(and(eq(meeting.id, id), eq(meeting.workspaceId, actor.workspaceId)))
    .returning();
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such meeting." });
  return row;
}

export async function deleteMeeting(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .delete(meeting)
    .where(and(eq(meeting.id, id), eq(meeting.workspaceId, actor.workspaceId)))
    .returning({ id: meeting.id });
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such meeting." });
}

// Public: anyone with the link may look a meeting up. A call from Soroi Chat opens the same way.
export async function meetingByCode(db: DbOrTx, code: string) {
  const [row] = await db
    .select()
    .from(meeting)
    .where(eq(meeting.code, code.trim().toLowerCase()));
  if (row) return { ...row, fromChat: false };
  const [call] = await db
    .select()
    .from(chatCall)
    .where(eq(chatCall.code, code.trim().toLowerCase()));
  return call
    ? { ...call, startsAt: null, endsAt: null, fromChat: true }
    : null;
}

export async function markJoined(db: DbOrTx, id: string, now = new Date()) {
  await db.update(meeting).set({ lastJoinedAt: now }).where(eq(meeting.id, id));
}
