import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, gte, lt } from "drizzle-orm";
import {
  addDays,
  localDate,
  startOfDay,
  weekDays,
} from "~/features/clock/zone";
import { entry } from "~/features/entries/server/schema";
import {
  displayName,
  workspaceMembers,
} from "~/features/members/server/members";

// Hours per person and day in one week. A running timer counts up to now.
export async function teamWeek(db: DbOrTx, actor: Actor, monday: string) {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can see the team's hours.",
    });
  }
  const days = weekDays(monday);
  const [members, rows] = await Promise.all([
    workspaceMembers(db, actor.workspaceId),
    db
      .select({
        userId: entry.userId,
        startedAt: entry.startedAt,
        endedAt: entry.endedAt,
      })
      .from(entry)
      .where(
        and(
          eq(entry.workspaceId, actor.workspaceId),
          gte(entry.startedAt, startOfDay(monday, actor.timeZone)),
          lt(entry.startedAt, startOfDay(addDays(monday, 7), actor.timeZone)),
        ),
      ),
  ]);
  const now = Date.now();
  const totals = new Map<string, Record<string, number>>();
  const running = new Set<string>();
  for (const row of rows) {
    const day = localDate(row.startedAt, actor.timeZone);
    const perDay = totals.get(row.userId) ?? {};
    perDay[day] =
      (perDay[day] ?? 0) +
      (row.endedAt?.getTime() ?? now) -
      row.startedAt.getTime();
    totals.set(row.userId, perDay);
    if (!row.endedAt) running.add(row.userId);
  }
  return {
    days,
    people: members.map((member) => {
      const perDay = totals.get(member.userId) ?? {};
      return {
        userId: member.userId,
        name: displayName(member),
        role: member.role,
        days: days.map((day) => perDay[day] ?? 0),
        totalMs: days.reduce((sum, day) => sum + (perDay[day] ?? 0), 0),
        running: running.has(member.userId),
      };
    }),
  };
}
