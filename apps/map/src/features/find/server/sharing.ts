import { createHash, randomBytes } from "node:crypto";
import type {
  Contact,
  Fix,
  FixSource,
  Person,
  SaveResult,
  Shares,
} from "~/features/find/find";
import { distance } from "@soroi/map-nav";
import {
  and,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { FRESH_MS, PING_GAP_MS } from "~/features/find/find";
import { authUser } from "~/features/find/server/auth-tables";
import { sendFixRequests } from "~/features/find/server/push";
import {
  liveLocation,
  locationShare,
  shareInvite,
} from "~/features/find/server/schema";
import { db } from "~/platform/db";

const INVITE_DAYS = 7;
const MAX_OPEN_INVITES = 20;
// Fixes closer than this to the last one count as the same spot.
const SAME_SPOT_M = 100;
// A phone that went silent (uninstalled, lost, dead) must not show its owner's last spot forever.
const KEEP_MS = 7 * 86_400_000;

const NO_LOCATION = {
  lng: null,
  lat: null,
  accuracy: null,
  fixedAt: null,
  since: null,
  checkedAt: null,
  source: null,
  battery: null,
};

const hash = (code: string) =>
  createHash("sha256").update(code).digest("base64url");

const ms = (date: Date | null) => (date ? date.getTime() : null);

const contactColumns = {
  id: authUser.id,
  name: authUser.name,
  email: authUser.email,
};

function toContact(row: {
  id: string;
  name: string | null;
  email: string;
}): Contact {
  return { id: row.id, name: row.name || row.email, email: row.email };
}

/** People who share their location with the viewer, with their newest fix. */
export async function peopleFor(
  viewerId: string,
): Promise<(Person & { pingedAt: number | null })[]> {
  const rows = await db
    .select({ ...contactColumns, location: liveLocation })
    .from(locationShare)
    .innerJoin(authUser, eq(authUser.id, locationShare.ownerId))
    .leftJoin(liveLocation, eq(liveLocation.userId, locationShare.ownerId))
    .where(eq(locationShare.viewerId, viewerId))
    .orderBy(authUser.name, authUser.email);
  return rows.map(({ location: l, ...contact }) => {
    const paused = l?.paused ?? false;
    const shown = l && !paused && l.lng !== null && l.lat !== null;
    const checkedAt = ms(l?.checkedAt ?? null);
    const pingedAt = ms(l?.pingedAt ?? null);
    return {
      ...toContact(contact),
      paused,
      position: shown ? [l.lng!, l.lat!] : null,
      accuracy: shown ? l.accuracy : null,
      fixedAt: shown ? ms(l.fixedAt) : null,
      since: shown ? ms(l.since) : null,
      checkedAt: shown ? checkedAt : null,
      battery: shown ? l.battery : null,
      asking:
        pingedAt !== null &&
        Date.now() - pingedAt < PING_GAP_MS &&
        pingedAt > (checkedAt ?? 0),
      pingedAt,
    };
  });
}

/**
 * The viewer has the map open. Phones whose fix is older than FRESH_MS get a push that asks
 * for one fresh fix, at most once per PING_GAP_MS each.
 */
export async function look(viewerId: string, now = new Date()) {
  await db
    .update(liveLocation)
    .set(NO_LOCATION)
    .where(lt(liveLocation.checkedAt, new Date(now.getTime() - KEEP_MS)));
  const people = await peopleFor(viewerId);
  const stale = people
    .filter((p) => !p.paused && (p.checkedAt ?? 0) < now.getTime() - FRESH_MS)
    .map((p) => p.id);
  let asked = new Set<string>();
  if (stale.length) {
    const due = new Date(now.getTime() - PING_GAP_MS);
    const rows = await db
      .update(liveLocation)
      .set({ pingedAt: now })
      .where(
        and(
          inArray(liveLocation.userId, stale),
          eq(liveLocation.paused, false),
          isNotNull(liveLocation.pushToken),
          or(isNull(liveLocation.pingedAt), lt(liveLocation.pingedAt, due)),
        ),
      )
      .returning({
        userId: liveLocation.userId,
        pushToken: liveLocation.pushToken,
      });
    asked = new Set(rows.map((row) => row.userId));
    const dead = await sendFixRequests(rows.map((row) => row.pushToken!));
    if (dead.length) {
      await db
        .update(liveLocation)
        .set({ pushToken: null })
        .where(inArray(liveLocation.pushToken, dead));
    }
  }
  return people.map((person) => {
    const { pingedAt, ...rest } = person;
    void pingedAt;
    return { ...rest, asking: rest.asking || asked.has(rest.id) };
  });
}

/**
 * Keeps the newest of the fixes. A batch can come late, after a fix from a ping, so an
 * older fix only confirms that the phone is alive. `kept` is false when nobody may see
 * the person: then nothing is stored.
 */
export async function saveFixes(
  userId: string,
  input: { fixes: Fix[]; source: FixSource; battery?: number | null },
  now = new Date(),
): Promise<SaveResult> {
  return db.transaction(async (tx) => {
    // The lock makes a pause, a sign-out or the last "stop" wait, so none of them loses to this fix.
    await tx.insert(liveLocation).values({ userId }).onConflictDoNothing();
    const [current] = await tx
      .select()
      .from(liveLocation)
      .where(eq(liveLocation.userId, userId))
      .for("update");
    if (!current || current.paused) return { paused: true, kept: false };
    const viewers = await tx.$count(
      locationShare,
      eq(locationShare.ownerId, userId),
    );
    if (!viewers) return { paused: false, kept: false };
    await tx
      .update(liveLocation)
      .set(newValues(current, input, now))
      .where(eq(liveLocation.userId, userId));
    return { paused: false, kept: true };
  });
}

function newValues(
  current: typeof liveLocation.$inferSelect,
  input: { fixes: Fix[]; source: FixSource; battery?: number | null },
  now: Date,
) {
  const newest = input.fixes.reduce((a, b) => (b.time > a.time ? b : a));
  // A phone clock can run ahead of the server's.
  const time = Math.min(newest.time, now.getTime());
  const battery = input.battery ?? current.battery;
  if (time <= (current.fixedAt?.getTime() ?? 0))
    return { checkedAt: now, battery, updatedAt: now };
  const position: [number, number] = [newest.lng, newest.lat];
  const sameSpot =
    current.lng !== null &&
    current.lat !== null &&
    current.since &&
    distance([current.lng, current.lat], position) <
      Math.max(SAME_SPOT_M, newest.accuracy);
  const fixedAt = new Date(time);
  return {
    lng: newest.lng,
    lat: newest.lat,
    accuracy: newest.accuracy,
    fixedAt,
    since: sameSpot ? current.since : fixedAt,
    checkedAt: now,
    source: input.source,
    battery,
    updatedAt: now,
  };
}

/** The phone's push token, so a viewer can ask it for a fresh fix. Null turns pings off. */
export async function registerDevice(
  userId: string,
  device: { pushToken: string | null; platform: "ios" | "android" },
) {
  // One phone per person: a token that moved to another account must not stay on the old one.
  if (device.pushToken) {
    await db
      .update(liveLocation)
      .set({ pushToken: null })
      .where(
        and(
          eq(liveLocation.pushToken, device.pushToken),
          sql`${liveLocation.userId} <> ${userId}`,
        ),
      );
  }
  await db
    .insert(liveLocation)
    .values({ userId, ...device })
    .onConflictDoUpdate({
      target: liveLocation.userId,
      set: { ...device, updatedAt: new Date() },
    });
}

/** Pausing drops the stored location at once, so nobody sees where the person was. */
export async function setPaused(userId: string, paused: boolean) {
  const cleared = paused ? NO_LOCATION : {};
  await db
    .insert(liveLocation)
    .values({ userId, paused })
    .onConflictDoUpdate({
      target: liveLocation.userId,
      set: { paused, ...cleared, updatedAt: new Date() },
    });
}

/**
 * The phone signed out: drop the location and the push token. Shares stay. The person counts as
 * paused, so a fix that was on its way is not stored. Turning sharing on again ends the pause.
 */
export async function forgetDevice(userId: string) {
  await setPaused(userId, true);
  await db
    .update(liveLocation)
    .set({ pushToken: null })
    .where(eq(liveLocation.userId, userId));
}

export async function sharesOf(userId: string): Promise<Shares> {
  const [me] = await db
    .select({ paused: liveLocation.paused, lng: liveLocation.lng })
    .from(liveLocation)
    .where(eq(liveLocation.userId, userId));
  const sharingWith = await db
    .select(contactColumns)
    .from(locationShare)
    .innerJoin(authUser, eq(authUser.id, locationShare.viewerId))
    .where(eq(locationShare.ownerId, userId))
    .orderBy(authUser.name, authUser.email);
  const seeing = await db
    .select(contactColumns)
    .from(locationShare)
    .innerJoin(authUser, eq(authUser.id, locationShare.ownerId))
    .where(eq(locationShare.viewerId, userId))
    .orderBy(authUser.name, authUser.email);
  return {
    paused: me?.paused ?? false,
    live: me !== undefined && me.lng !== null,
    sharingWith: sharingWith.map(toContact),
    seeing: seeing.map(toContact),
  };
}

/**
 * Removes one direction. Both the owner (stop sharing) and the viewer (hide) may do it.
 * With the last viewer the stored location goes too.
 */
export async function removeShare(ownerId: string, viewerId: string) {
  await db.transaction(async (tx) => {
    await tx
      .select({ userId: liveLocation.userId })
      .from(liveLocation)
      .where(eq(liveLocation.userId, ownerId))
      .for("update");
    await tx
      .delete(locationShare)
      .where(
        and(
          eq(locationShare.ownerId, ownerId),
          eq(locationShare.viewerId, viewerId),
        ),
      );
    const viewers = await tx.$count(
      locationShare,
      eq(locationShare.ownerId, ownerId),
    );
    if (!viewers)
      await tx
        .update(liveLocation)
        .set(NO_LOCATION)
        .where(eq(liveLocation.userId, ownerId));
  });
}

/** The owner removes a viewer. Open links go too: the viewer may hold one and could come back. */
export async function stopShare(ownerId: string, viewerId: string) {
  await db.delete(shareInvite).where(eq(shareInvite.ownerId, ownerId));
  await removeShare(ownerId, viewerId);
}

/** A one-time code. The person who opens the link first sees the owner's location. */
export async function createInvite(ownerId: string, now = new Date()) {
  await db.delete(shareInvite).where(lt(shareInvite.expiresAt, now));
  const [open] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(shareInvite)
    .where(eq(shareInvite.ownerId, ownerId));
  if ((open?.count ?? 0) >= MAX_OPEN_INVITES) return null;
  const code = randomBytes(18).toString("base64url");
  const expiresAt = new Date(now.getTime() + INVITE_DAYS * 86_400_000);
  await db.insert(shareInvite).values({ id: hash(code), ownerId, expiresAt });
  return { code, expiresAt: expiresAt.getTime() };
}

async function openInvite(code: string, now: Date) {
  if (!/^[\w-]{16,64}$/.test(code)) return null;
  const [row] = await db
    .select({ ...contactColumns, inviteId: shareInvite.id })
    .from(shareInvite)
    .innerJoin(authUser, eq(authUser.id, shareInvite.ownerId))
    .where(and(eq(shareInvite.id, hash(code)), gt(shareInvite.expiresAt, now)));
  return row ?? null;
}

/** Who sent the invite. Null when it is used up, expired or wrong. */
export async function inviteInfo(code: string, now = new Date()) {
  const row = await openInvite(code, now);
  return row ? toContact(row) : null;
}

export type AcceptResult =
  | { ok: true; owner: Contact }
  | { ok: false; error: "invalid" | "own" };

/** Uses the invite up. With `shareBack` the viewer shares their location with the owner too. */
export async function acceptInvite(
  viewerId: string,
  code: string,
  shareBack: boolean,
  now = new Date(),
): Promise<AcceptResult> {
  const row = await openInvite(code, now);
  if (!row) return { ok: false, error: "invalid" };
  if (row.id === viewerId) return { ok: false, error: "own" };
  return db.transaction(async (tx) => {
    const used = await tx
      .delete(shareInvite)
      .where(eq(shareInvite.id, row.inviteId))
      .returning({ id: shareInvite.id });
    // Two people opened the same link at once. Only the first one gets it.
    if (!used.length) return { ok: false as const, error: "invalid" as const };
    const rows = [{ ownerId: row.id, viewerId }];
    if (shareBack) rows.push({ ownerId: viewerId, viewerId: row.id });
    await tx.insert(locationShare).values(rows).onConflictDoNothing();
    return { ok: true as const, owner: toContact(row) };
  });
}
