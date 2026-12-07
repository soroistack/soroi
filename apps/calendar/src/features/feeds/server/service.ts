import type { MemberColorId } from "@soroi/suite";
import type { Actor } from "~/features/calendars/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { calendar, subscription } from "~/features/calendars/server/schema";
import { requireCalendar } from "~/features/calendars/server/service";
import { event } from "~/features/events/server/schema";
import {
  downloadFeed,
  isFeedError,
  normalizeFeedUrl,
} from "~/features/feeds/server/fetch";
import { parseFeed } from "~/features/feeds/server/parse";

// Google publishes its secret addresses with a few minutes of delay, so faster gains little.
export const FEED_REFRESH_MS = 15 * 60_000;

function hostName(url: string) {
  return new URL(url).hostname.replace(/^www\./, "");
}

// Downloads the feed and replaces the calendar's events with it. A failed download keeps the
// old events and stores the reason, so the lists can show it.
export async function refreshFeed(db: DbOrTx, calendarId: string) {
  const [row] = await db
    .select({ feedUrl: calendar.feedUrl, ownerId: calendar.ownerId })
    .from(calendar)
    .where(eq(calendar.id, calendarId));
  if (!row?.feedUrl) return { name: null, error: null };
  try {
    const parsed = parseFeed(await downloadFeed(row.feedUrl));
    await db.transaction(async (tx) => {
      await tx.delete(event).where(eq(event.calendarId, calendarId));
      for (let i = 0; i < parsed.events.length; i += 500) {
        await tx.insert(event).values(
          parsed.events.slice(i, i + 500).map((item) => ({
            ...item,
            calendarId,
            createdBy: row.ownerId,
            updatedBy: row.ownerId,
          })),
        );
      }
      await tx
        .update(calendar)
        .set({ feedSyncedAt: new Date(), feedError: null })
        .where(eq(calendar.id, calendarId));
    });
    return { name: parsed.name, error: null };
  } catch (error) {
    const message = isFeedError(error)
      ? error.message
      : "The calendar could not be read.";
    if (!isFeedError(error))
      console.error("feed refresh failed", calendarId, error);
    await db
      .update(calendar)
      .set({ feedSyncedAt: new Date(), feedError: message })
      .where(eq(calendar.id, calendarId));
    return { name: null, error: message };
  }
}

// Adds a calendar from an iCal link to the person's own calendars. The first download runs
// before the answer, so a wrong link fails here and leaves nothing behind.
export async function subscribeFeed(
  db: DbOrTx,
  actor: Actor,
  input: { url: string; name?: string; color: MemberColorId },
) {
  let url: string;
  try {
    url = normalizeFeedUrl(input.url);
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: isFeedError(error) ? error.message : "This link does not work.",
    });
  }
  const [taken] = await db
    .select({ id: calendar.id })
    .from(calendar)
    .where(
      and(
        eq(calendar.workspaceId, actor.workspaceId),
        eq(calendar.ownerId, actor.userId),
        eq(calendar.feedUrl, url),
      ),
    );
  if (taken) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "This calendar is in your list already.",
    });
  }
  const [created] = await db
    .insert(calendar)
    .values({
      workspaceId: actor.workspaceId,
      ownerId: actor.userId,
      name: input.name?.trim() || hostName(url),
      color: input.color,
      feedUrl: url,
    })
    .returning({ id: calendar.id });
  const id = created!.id;
  await db
    .insert(subscription)
    .values({ userId: actor.userId, calendarId: id });
  const result = await refreshFeed(db, id);
  if (result.error) {
    await db.delete(calendar).where(eq(calendar.id, id));
    throw new TRPCError({ code: "BAD_REQUEST", message: result.error });
  }
  if (!input.name?.trim() && result.name) {
    await db
      .update(calendar)
      .set({ name: result.name })
      .where(eq(calendar.id, id));
  }
  return { id };
}

// The owner's "Sync now".
export async function refreshFeedNow(
  db: DbOrTx,
  actor: Actor,
  calendarId: string,
) {
  const found = await requireCalendar(db, actor, calendarId, "owner");
  if (!found.feed) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This calendar is not from a link.",
    });
  }
  const result = await refreshFeed(db, calendarId);
  if (result.error) {
    throw new TRPCError({ code: "BAD_REQUEST", message: result.error });
  }
}

// Feeds not downloaded in the last FEED_REFRESH_MS, oldest first.
export async function refreshStaleFeeds(db: DbOrTx, limit = 20) {
  const due = await db
    .select({ id: calendar.id })
    .from(calendar)
    .where(
      and(
        isNotNull(calendar.feedUrl),
        or(
          isNull(calendar.feedSyncedAt),
          lt(calendar.feedSyncedAt, new Date(Date.now() - FEED_REFRESH_MS)),
        ),
      ),
    )
    .orderBy(calendar.feedSyncedAt)
    .limit(limit);
  for (const row of due) {
    await refreshFeed(db, row.id);
  }
  return due.length;
}
