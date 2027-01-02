import { randomBytes } from "node:crypto";
import type { MediaItem } from "~/features/media/media-item";
import type { Actor } from "~/features/media/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { album, albumItem, albumShare } from "~/features/albums/server/schema";
import { media } from "~/features/media/server/schema";
import {
  albumOpenTo,
  itemColumns,
  ownLibrary,
  sharesWorkspaceWithOwner,
} from "~/features/media/server/service";
import {
  displayName,
  knowsPerson,
  namesOf,
  peopleKnownTo,
} from "~/features/members/server/members";

export const SHARE_LEVELS = ["none", "view", "add"] as const;
export type ShareLevel = (typeof SHARE_LEVELS)[number];
// What the person may do with an album: everything as its owner, or what their share allows.
export type AlbumRole = "owner" | "view" | "add";

export type AlbumCard = {
  id: string;
  title: string;
  count: number;
  coverId: string | null;
  role: AlbumRole;
  sharedWith: number;
  hasLink: boolean;
  ownerName: string | null;
  firstDay: string | null;
  lastDay: string | null;
};

const FORMER = "A former member";

function shareOf(actor: Actor) {
  return sql<
    "view" | "add" | null
  >`(select ${albumShare.level} from ${albumShare} where ${albumShare.albumId} = ${album.id} and ${albumShare.userId} = ${actor.userId})`;
}

const shareCount = sql<number>`(select count(*)::int from ${albumShare} where ${albumShare.albumId} = ${album.id} and ${sharesWorkspaceWithOwner})`;

async function findAlbum(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .select({
      album,
      share: shareOf(actor),
      sharedWith: shareCount,
    })
    .from(album)
    .where(and(eq(album.id, id), albumOpenTo(actor)));
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such album." });
  const role: AlbumRole =
    row.album.ownerId === actor.userId ? "owner" : (row.share ?? "view");
  return { ...row.album, role, sharedWith: row.sharedWith };
}

async function ownAlbum(db: DbOrTx, actor: Actor, id: string) {
  const row = await findAlbum(db, actor, id);
  if (row.role !== "owner")
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the owner of the album can do that.",
    });
  return row;
}

// The cover is the chosen photo, else the newest photo in the album.
export async function listAlbums(db: DbOrTx, actor: Actor) {
  const rows = await db
    .select({
      id: album.id,
      title: album.title,
      ownerId: album.ownerId,
      share: shareOf(actor),
      sharedWith: shareCount,
      shareToken: album.shareToken,
      coverId: album.coverId,
      updatedAt: album.updatedAt,
      count: sql<number>`count(${media.id})::int`,
      newestId: sql<
        string | null
      >`(array_agg(${media.id} order by ${media.takenAt} desc) filter (where ${media.id} is not null))[1]`,
      firstDay: sql<string | null>`min(${media.takenAt})::date::text`,
      lastDay: sql<string | null>`max(${media.takenAt})::date::text`,
    })
    .from(album)
    .leftJoin(albumItem, eq(albumItem.albumId, album.id))
    .leftJoin(
      media,
      and(
        eq(media.id, albumItem.mediaId),
        isNull(media.deletedAt),
        eq(media.locked, false),
      ),
    )
    .where(albumOpenTo(actor))
    .groupBy(album.id)
    .orderBy(desc(album.updatedAt));
  const names = await namesOf(
    db,
    rows
      .filter((row) => row.ownerId !== actor.userId)
      .map((row) => row.ownerId),
  );
  const card = (row: (typeof rows)[number]): AlbumCard => ({
    id: row.id,
    title: row.title,
    count: row.count,
    coverId: row.coverId ?? row.newestId,
    role: row.ownerId === actor.userId ? "owner" : (row.share ?? "view"),
    sharedWith: row.ownerId === actor.userId ? row.sharedWith : 0,
    hasLink: row.shareToken !== null,
    ownerName:
      row.ownerId === actor.userId ? null : (names.get(row.ownerId) ?? FORMER),
    firstDay: row.firstDay,
    lastDay: row.lastDay,
  });
  return {
    own: rows.filter((row) => row.ownerId === actor.userId).map(card),
    shared: rows.filter((row) => row.ownerId !== actor.userId).map(card),
  };
}

function albumItems(db: DbOrTx, albumId: string): Promise<MediaItem[]> {
  return db
    .select(itemColumns)
    .from(albumItem)
    .innerJoin(media, eq(media.id, albumItem.mediaId))
    .where(
      and(
        eq(albumItem.albumId, albumId),
        isNull(media.deletedAt),
        eq(media.locked, false),
      ),
    )
    .orderBy(asc(media.takenAt));
}

export async function getAlbum(db: DbOrTx, actor: Actor, id: string) {
  const row = await findAlbum(db, actor, id);
  const own = row.role === "owner";
  const names = own ? null : await namesOf(db, [row.ownerId]);
  return {
    id: row.id,
    title: row.title,
    coverId: row.coverId,
    role: row.role,
    sharedWith: own ? row.sharedWith : 0,
    shareToken: own ? row.shareToken : null,
    canEdit: own,
    canAdd: row.role !== "view",
    ownerName: names ? (names.get(row.ownerId) ?? FORMER) : null,
    items: await albumItems(db, id),
  };
}

export type AlbumDetail = Awaited<ReturnType<typeof getAlbum>>;

async function insertItems(
  db: DbOrTx,
  actor: Actor,
  albumId: string,
  mediaIds: string[],
) {
  if (mediaIds.length === 0) return 0;
  // Only the person's own photos go in. Ids of other people's photos are skipped.
  const mine = await db
    .select({ id: media.id })
    .from(media)
    .where(and(ownLibrary(actor), inArray(media.id, mediaIds)));
  if (mine.length === 0) return 0;
  const added = await db
    .insert(albumItem)
    .values(
      mine.map((row) => ({ albumId, mediaId: row.id, addedBy: actor.userId })),
    )
    .onConflictDoNothing()
    .returning({ id: albumItem.mediaId });
  await db
    .update(album)
    .set({ updatedAt: new Date() })
    .where(eq(album.id, albumId));
  return added.length;
}

export async function createAlbum(
  db: DbOrTx,
  actor: Actor,
  title: string,
  mediaIds: string[] = [],
  id?: string,
) {
  const [row] = await db
    .insert(album)
    .values({
      id,
      ownerId: actor.userId,
      title: title.trim() || "Untitled album",
    })
    .onConflictDoNothing({ target: album.id })
    .returning({ id: album.id });
  if (!row) await updateAlbum(db, actor, id!, { title });
  const albumId = row?.id ?? id!;
  const added = await insertItems(db, actor, albumId, mediaIds);
  return { id: albumId, added };
}

export async function addToAlbum(
  db: DbOrTx,
  actor: Actor,
  albumId: string,
  mediaIds: string[],
) {
  const row = await findAlbum(db, actor, albumId);
  if (row.role === "view")
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You may look at this album, but not add to it.",
    });
  return insertItems(db, actor, albumId, mediaIds);
}

// The owner removes any photo. Others remove only the photos they added.
export async function removeFromAlbum(
  db: DbOrTx,
  actor: Actor,
  albumId: string,
  mediaIds: string[],
) {
  const row = await findAlbum(db, actor, albumId);
  await db
    .delete(albumItem)
    .where(
      and(
        eq(albumItem.albumId, albumId),
        inArray(albumItem.mediaId, mediaIds),
        row.role === "owner" ? undefined : eq(albumItem.addedBy, actor.userId),
      ),
    );
}

export async function updateAlbum(
  db: DbOrTx,
  actor: Actor,
  id: string,
  change: { title?: string; coverId?: string | null },
) {
  await ownAlbum(db, actor, id);
  await db
    .update(album)
    .set({
      ...(change.title === undefined
        ? {}
        : { title: change.title.trim() || "Untitled album" }),
      ...(change.coverId === undefined ? {} : { coverId: change.coverId }),
      updatedAt: new Date(),
    })
    .where(eq(album.id, id));
}

export async function setLink(
  db: DbOrTx,
  actor: Actor,
  id: string,
  link: boolean,
) {
  const row = await ownAlbum(db, actor, id);
  const shareToken = link
    ? (row.shareToken ?? randomBytes(18).toString("base64url"))
    : null;
  await db.update(album).set({ shareToken }).where(eq(album.id, id));
  return { shareToken };
}

// People who share a workspace with the owner, with their level on this album ("none" without a share).
export async function albumSharing(db: DbOrTx, actor: Actor, id: string) {
  const row = await ownAlbum(db, actor, id);
  const [people, shares] = await Promise.all([
    peopleKnownTo(db, actor.userId),
    db
      .select({ userId: albumShare.userId, level: albumShare.level })
      .from(albumShare)
      .where(eq(albumShare.albumId, id)),
  ]);
  const levels = new Map(shares.map((share) => [share.userId, share.level]));
  return people
    .filter((person) => person.userId !== row.ownerId)
    .map((person) => ({
      userId: person.userId,
      name: displayName(person),
      email: person.email,
      level: (levels.get(person.userId) ?? "none") as ShareLevel,
    }));
}

export async function setShare(
  db: DbOrTx,
  actor: Actor,
  id: string,
  userId: string,
  level: ShareLevel,
) {
  const row = await ownAlbum(db, actor, id);
  if (userId === row.ownerId)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The owner always has full access.",
    });
  if (level === "none") {
    await db
      .delete(albumShare)
      .where(and(eq(albumShare.albumId, id), eq(albumShare.userId, userId)));
    return;
  }
  if (!(await knowsPerson(db, actor.userId, userId)))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "You can share only with people in one of your workspaces.",
    });
  await db
    .insert(albumShare)
    .values({ albumId: id, userId, level })
    .onConflictDoUpdate({
      target: [albumShare.albumId, albumShare.userId],
      set: { level },
    });
}

// Deleting an album keeps its photos in the owners' libraries.
export async function deleteAlbum(db: DbOrTx, actor: Actor, id: string) {
  await ownAlbum(db, actor, id);
  await db.delete(album).where(eq(album.id, id));
}

// A public link: anyone with the token sees the title and the photos, nothing else.
export async function sharedAlbum(db: DbOrTx, token: string) {
  const [row] = await db
    .select()
    .from(album)
    .where(eq(album.shareToken, token));
  if (!row)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This link no longer works.",
    });
  const names = await namesOf(db, [row.ownerId]);
  return {
    title: row.title,
    ownerName: names.get(row.ownerId) ?? null,
    items: await albumItems(db, row.id),
  };
}

export async function sharedAlbumHas(
  db: DbOrTx,
  token: string,
  mediaId: string,
) {
  const [row] = await db
    .select({ id: albumItem.mediaId })
    .from(albumItem)
    .innerJoin(album, eq(album.id, albumItem.albumId))
    .where(and(eq(album.shareToken, token), eq(albumItem.mediaId, mediaId)));
  return row !== undefined;
}
