import type { MemberColorId } from "@soroi/suite";
import type { AccessLevel } from "~/features/calendars/access";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull, ne, or, sql } from "drizzle-orm";
import { strongest } from "~/features/calendars/access";
import {
  calendar,
  share,
  subscription,
  viewer,
} from "~/features/calendars/server/schema";
import { countryName } from "~/features/holidays/server/holidays";
import { authUser } from "~/features/members/server/auth-tables";
import {
  displayName,
  isMember,
  workspaceMembers,
} from "~/features/members/server/members";

// The person and workspace behind a call, from the session or from Account's MCP relay token.
export type Actor = { userId: string; workspaceId: string };

export type CalendarRole = "owner" | "view" | "edit";

export type VisibleCalendar = {
  id: string;
  name: string;
  color: MemberColorId;
  ownerId: string;
  ownerName: string;
  role: CalendarRole;
  workspaceAccess: AccessLevel;
  // People with their own share. Zero for calendars of others, whose shares the person does not see.
  sharedWith: number;
  // In the person's list. Own calendars always are.
  listed: boolean;
  active: boolean;
  // From an iCal link: read-only events, refreshed by the server. Only the owner sees the link.
  feed: boolean;
  feedUrl: string | null;
  feedSyncedAt: Date | null;
  feedError: string | null;
};

export const DEFAULT_CALENDAR_NAME = "Personal";

function roleOf(
  actor: Actor,
  row: { ownerId: string; workspaceAccess: AccessLevel },
  shared: AccessLevel | null,
): CalendarRole | null {
  if (row.ownerId === actor.userId) return "owner";
  const level = strongest(row.workspaceAccess, shared);
  return level === "none" ? null : level;
}

// Every calendar of the workspace the person may see, with their own list state.
export async function visibleCalendars(
  db: DbOrTx,
  actor: Actor,
): Promise<VisibleCalendar[]> {
  const rows = await db
    .select({
      id: calendar.id,
      name: calendar.name,
      color: calendar.color,
      ownerId: calendar.ownerId,
      ownerName: authUser.name,
      ownerEmail: authUser.email,
      workspaceAccess: calendar.workspaceAccess,
      feedUrl: calendar.feedUrl,
      feedSyncedAt: calendar.feedSyncedAt,
      feedError: calendar.feedError,
      shared: share.level,
      sharedWith: sql<number>`(select count(*)::int from ${share} s where s.calendar_id = ${calendar.id})`,
      subscribed: sql<boolean>`${subscription.userId} is not null`,
      active: subscription.active,
    })
    .from(calendar)
    .leftJoin(authUser, eq(authUser.id, calendar.ownerId))
    .leftJoin(
      share,
      and(eq(share.calendarId, calendar.id), eq(share.userId, actor.userId)),
    )
    .leftJoin(
      subscription,
      and(
        eq(subscription.calendarId, calendar.id),
        eq(subscription.userId, actor.userId),
      ),
    )
    .where(
      and(
        eq(calendar.workspaceId, actor.workspaceId),
        or(
          eq(calendar.ownerId, actor.userId),
          ne(calendar.workspaceAccess, "none"),
          sql`${share.userId} is not null`,
        ),
      ),
    )
    .orderBy(calendar.createdAt);
  return rows.flatMap((row) => {
    const role = roleOf(actor, row, row.shared);
    if (!role) return [];
    return [
      {
        id: row.id,
        name: row.name,
        color: row.color,
        ownerId: row.ownerId,
        ownerName: displayName({
          name: row.ownerName ?? "",
          email: row.ownerEmail ?? "Someone",
        }),
        role,
        workspaceAccess: row.workspaceAccess,
        sharedWith: role === "owner" ? row.sharedWith : 0,
        listed: role === "owner" || row.subscribed,
        active: row.active ?? true,
        feed: row.feedUrl !== null,
        feedUrl: role === "owner" ? row.feedUrl : null,
        feedSyncedAt: row.feedSyncedAt,
        feedError: row.feedError,
      },
    ];
  });
}

// Everyone has at least one calendar of their own, so a new event always has a home.
export async function ensureOwnCalendar(db: DbOrTx, actor: Actor) {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`calendar:${actor.workspaceId}:${actor.userId}`}))`,
    );
    const [own] = await tx
      .select({ id: calendar.id })
      .from(calendar)
      .where(
        and(
          eq(calendar.workspaceId, actor.workspaceId),
          eq(calendar.ownerId, actor.userId),
          isNull(calendar.feedUrl),
        ),
      )
      .limit(1);
    if (!own) {
      await createCalendar(tx, actor, {
        name: DEFAULT_CALENDAR_NAME,
        color: "violet",
      });
    }
  });
}

// The person's own switches. Defaults apply until they change one.
export async function viewerSettings(db: DbOrTx, actor: Actor) {
  const [row] = await db
    .select({
      notesActive: viewer.notesActive,
      holidayCountry: viewer.holidayCountry,
      holidaysActive: viewer.holidaysActive,
    })
    .from(viewer)
    .where(
      and(
        eq(viewer.userId, actor.userId),
        eq(viewer.workspaceId, actor.workspaceId),
      ),
    );
  return {
    notesActive: row?.notesActive ?? true,
    holidayCountry: row?.holidayCountry ?? null,
    holidaysActive: row?.holidaysActive ?? true,
  };
}

export async function listCalendars(db: DbOrTx, actor: Actor) {
  await ensureOwnCalendar(db, actor);
  const [calendars, settings] = await Promise.all([
    visibleCalendars(db, actor),
    viewerSettings(db, actor),
  ]);
  return {
    calendars,
    notesActive: settings.notesActive,
    holidays: {
      country: settings.holidayCountry,
      countryName: settings.holidayCountry
        ? countryName(settings.holidayCountry)
        : null,
      active: settings.holidaysActive,
    },
  };
}

const roleRank: Record<CalendarRole, number> = { view: 1, edit: 2, owner: 3 };

// A calendar the person may see is NOT_FOUND to everyone else, so ids do not leak.
export async function requireCalendar(
  db: DbOrTx,
  actor: Actor,
  calendarId: string,
  need: CalendarRole,
) {
  const found = (await visibleCalendars(db, actor)).find(
    (row) => row.id === calendarId,
  );
  if (!found) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Calendar not found." });
  }
  if (roleRank[found.role] < roleRank[need]) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        need === "owner"
          ? "Only the owner can change this calendar."
          : "You can only see the events of this calendar.",
    });
  }
  if (need === "edit" && found.feed) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "This calendar comes from a link. Change its events at the source.",
    });
  }
  return found;
}

export async function createCalendar(
  db: DbOrTx,
  actor: Actor,
  input: { name: string; color: MemberColorId },
) {
  const [created] = await db
    .insert(calendar)
    .values({
      workspaceId: actor.workspaceId,
      ownerId: actor.userId,
      name: input.name,
      color: input.color,
    })
    .returning({ id: calendar.id });
  await db
    .insert(subscription)
    .values({ userId: actor.userId, calendarId: created!.id });
  return created!;
}

export async function updateCalendar(
  db: DbOrTx,
  actor: Actor,
  calendarId: string,
  input: {
    name?: string;
    color?: MemberColorId;
    workspaceAccess?: AccessLevel;
  },
) {
  await requireCalendar(db, actor, calendarId, "owner");
  await db.update(calendar).set(input).where(eq(calendar.id, calendarId));
}

export async function deleteCalendar(
  db: DbOrTx,
  actor: Actor,
  calendarId: string,
) {
  await requireCalendar(db, actor, calendarId, "owner");
  const own = (await visibleCalendars(db, actor)).filter(
    (row) => row.role === "owner" && !row.feed,
  );
  const found = own.find((row) => row.id === calendarId);
  if (found && own.length <= 1) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This is your only calendar. Make another one first.",
    });
  }
  await db.delete(calendar).where(eq(calendar.id, calendarId));
}

export async function calendarSharing(
  db: DbOrTx,
  actor: Actor,
  calendarId: string,
) {
  const found = await requireCalendar(db, actor, calendarId, "owner");
  const [members, shares] = await Promise.all([
    workspaceMembers(db, actor.workspaceId),
    db
      .select({ userId: share.userId, level: share.level })
      .from(share)
      .where(eq(share.calendarId, calendarId)),
  ]);
  const levels = new Map(shares.map((row) => [row.userId, row.level]));
  return {
    workspaceAccess: found.workspaceAccess,
    // Everyone but the owner, with the level of their own share ("none" without one).
    people: members
      .filter((member) => member.userId !== found.ownerId)
      .map((member) => ({
        userId: member.userId,
        name: displayName(member),
        email: member.email,
        level: (levels.get(member.userId) ?? "none") as AccessLevel,
      })),
  };
}

export async function setShare(
  db: DbOrTx,
  actor: Actor,
  calendarId: string,
  userId: string,
  level: AccessLevel,
) {
  const found = await requireCalendar(db, actor, calendarId, "owner");
  if (userId === found.ownerId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The owner always has full access.",
    });
  }
  if (level === "none") {
    await db
      .delete(share)
      .where(and(eq(share.calendarId, calendarId), eq(share.userId, userId)));
    return;
  }
  if (!(await isMember(db, actor.workspaceId, userId))) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "That person is not in this workspace.",
    });
  }
  await db
    .insert(share)
    .values({ calendarId, userId, level })
    .onConflictDoUpdate({
      target: [share.calendarId, share.userId],
      set: { level },
    });
}

// Adds a calendar to the person's list, or shows or hides it there.
export async function setListed(
  db: DbOrTx,
  actor: Actor,
  calendarId: string,
  input: { listed: boolean; active?: boolean },
) {
  const found = await requireCalendar(db, actor, calendarId, "view");
  if (!input.listed) {
    if (found.role === "owner") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Your own calendars stay in your list. Hide it instead.",
      });
    }
    await db
      .delete(subscription)
      .where(
        and(
          eq(subscription.calendarId, calendarId),
          eq(subscription.userId, actor.userId),
        ),
      );
    return;
  }
  const active = input.active ?? true;
  await db
    .insert(subscription)
    .values({ userId: actor.userId, calendarId, active })
    .onConflictDoUpdate({
      target: [subscription.userId, subscription.calendarId],
      set: { active },
    });
}

export async function setNotesActive(
  db: DbOrTx,
  actor: Actor,
  notesActive: boolean,
) {
  await db
    .insert(viewer)
    .values({ ...actor, notesActive })
    .onConflictDoUpdate({
      target: [viewer.userId, viewer.workspaceId],
      set: { notesActive },
    });
}

export async function setHolidays(
  db: DbOrTx,
  actor: Actor,
  change: { country?: string | null; active?: boolean },
) {
  const set = {
    ...(change.country !== undefined ? { holidayCountry: change.country } : {}),
    ...(change.active !== undefined ? { holidaysActive: change.active } : {}),
  };
  await db
    .insert(viewer)
    .values({ ...actor, ...set })
    .onConflictDoUpdate({
      target: [viewer.userId, viewer.workspaceId],
      set,
    });
}
