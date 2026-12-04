import type { SQL } from "drizzle-orm";
import type { MediaItem } from "~/features/media/media-item";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { album, albumItem } from "~/features/albums/server/schema";
import { media } from "~/features/media/server/schema";
import { removeMediaFiles } from "~/features/media/server/storage";
import { TRASH_DAYS } from "~/features/media/trash";
import {
  workspaceMembers,
  displayName,
} from "~/features/members/server/members";
import { isEmptyQuery, parseQuery } from "~/features/search/query";

export type Actor = { userId: string; workspaceId: string };

export const itemColumns = {
  id: media.id,
  kind: media.kind,
  width: media.width,
  height: media.height,
  durationMs: media.durationMs,
  takenAt: media.takenAt,
  favorite: media.favorite,
  hasThumb: media.hasThumb,
  fileName: media.fileName,
  place: media.place,
};

// The library leaves out private items. Only the private collection lists them.
export function ownLibrary(actor: Actor) {
  return and(
    eq(media.workspaceId, actor.workspaceId),
    eq(media.ownerId, actor.userId),
    isNull(media.deletedAt),
    eq(media.locked, false),
  );
}

export function ownPrivate(actor: Actor) {
  return and(
    eq(media.workspaceId, actor.workspaceId),
    eq(media.ownerId, actor.userId),
    isNull(media.deletedAt),
    eq(media.locked, true),
  );
}

// Someone else's photo shows when it is in an album the workspace may see.
export function visibleMedia(actor: Actor) {
  return and(
    eq(media.workspaceId, actor.workspaceId),
    isNull(media.deletedAt),
    eq(media.locked, false),
    or(
      eq(media.ownerId, actor.userId),
      sql`exists (select 1 from ${albumItem} join ${album} on ${album.id} = ${albumItem.albumId}
        where ${albumItem.mediaId} = ${media.id} and ${album.workspaceId} = ${actor.workspaceId}
        and (${album.ownerId} = ${actor.userId} or ${album.workspaceAccess} <> 'none'))`,
    ),
  );
}

export function timeline(db: DbOrTx, actor: Actor): Promise<MediaItem[]> {
  return db
    .select(itemColumns)
    .from(media)
    .where(ownLibrary(actor))
    .orderBy(desc(media.takenAt), desc(media.id));
}

export function trash(db: DbOrTx, actor: Actor): Promise<MediaItem[]> {
  return db
    .select(itemColumns)
    .from(media)
    .where(
      and(
        eq(media.workspaceId, actor.workspaceId),
        eq(media.ownerId, actor.userId),
        isNotNull(media.deletedAt),
        eq(media.locked, false),
      ),
    )
    .orderBy(desc(media.deletedAt));
}

export function onDay(
  db: DbOrTx,
  actor: Actor,
  day: string,
): Promise<MediaItem[]> {
  return db
    .select(itemColumns)
    .from(media)
    .where(and(ownLibrary(actor), sql`${media.takenAt}::date = ${day}::date`))
    .orderBy(asc(media.takenAt));
}

export type Memory = { day: string; years: number; items: MediaItem[] };

// "On this day": photos taken on today's date in earlier years, newest year first.
export async function memories(
  db: DbOrTx,
  actor: Actor,
  today: string,
): Promise<Memory[]> {
  const [year, month, day] = today.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const rows = await db
    .select(itemColumns)
    .from(media)
    .where(
      and(
        ownLibrary(actor),
        sql`extract(month from ${media.takenAt}) = ${month}`,
        sql`extract(day from ${media.takenAt}) = ${day}`,
        sql`extract(year from ${media.takenAt}) < ${year}`,
      ),
    )
    .orderBy(desc(media.takenAt));
  const byDay = new Map<string, MediaItem[]>();
  for (const row of rows) {
    const key = row.takenAt.slice(0, 10);
    byDay.set(key, [...(byDay.get(key) ?? []), row]);
  }
  return [...byDay].map(([key, items]) => ({
    day: key,
    years: year - Number(key.slice(0, 4)),
    items: [...items].reverse(),
  }));
}

export type PlacedItem = MediaItem & { latitude: number; longitude: number };

export function placed(db: DbOrTx, actor: Actor): Promise<PlacedItem[]> {
  return db
    .select({
      ...itemColumns,
      latitude: sql<number>`${media.latitude}`,
      longitude: sql<number>`${media.longitude}`,
    })
    .from(media)
    .where(
      and(
        ownLibrary(actor),
        isNotNull(media.latitude),
        isNotNull(media.longitude),
      ),
    )
    .orderBy(desc(media.takenAt));
}

function likePattern(word: string) {
  return `%${word.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export async function search(
  db: DbOrTx,
  actor: Actor,
  text: string,
  limit = 500,
): Promise<MediaItem[]> {
  const query = parseQuery(text);
  if (isEmptyQuery(query)) return [];
  const filters: (SQL | undefined)[] = [ownLibrary(actor)];
  for (const word of query.words) {
    const pattern = likePattern(word);
    filters.push(
      or(
        sql`concat_ws(' ', ${media.fileName}, ${media.description}, ${media.place}, ${media.camera}, array_to_string(${media.labels}, ' ')) ilike ${pattern}`,
        sql`exists (select 1 from ${albumItem} join ${album} on ${album.id} = ${albumItem.albumId}
          where ${albumItem.mediaId} = ${media.id} and ${album.title} ilike ${pattern})`,
      ),
    );
  }
  if (query.years.length)
    filters.push(
      sql`extract(year from ${media.takenAt}) in (${sql.join(
        query.years.map((y) => sql`${y}`),
        sql`, `,
      )})`,
    );
  if (query.months.length)
    filters.push(
      sql`extract(month from ${media.takenAt}) in (${sql.join(
        query.months.map((m) => sql`${m}`),
        sql`, `,
      )})`,
    );
  if (query.kind) filters.push(eq(media.kind, query.kind));
  if (query.favorite) filters.push(eq(media.favorite, true));
  return db
    .select(itemColumns)
    .from(media)
    .where(and(...filters))
    .orderBy(desc(media.takenAt))
    .limit(limit);
}

// Photos nobody has described yet, newest first. Agents label them over MCP.
export function unlabeled(
  db: DbOrTx,
  actor: Actor,
  limit: number,
): Promise<MediaItem[]> {
  return db
    .select(itemColumns)
    .from(media)
    .where(
      and(
        ownLibrary(actor),
        sql`cardinality(${media.labels}) = 0`,
        eq(media.description, ""),
      ),
    )
    .orderBy(desc(media.takenAt))
    .limit(limit);
}

export async function labelStats(db: DbOrTx, actor: Actor) {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      labeled: sql<number>`count(*) filter (where cardinality(${media.labels}) > 0 or ${media.description} <> '')::int`,
    })
    .from(media)
    .where(ownLibrary(actor));
  return row ?? { total: 0, labeled: 0 };
}

// `unlocked` is true while the person's private collection is open. Then its items show too.
export async function getDetail(
  db: DbOrTx,
  actor: Actor,
  id: string,
  unlocked = false,
) {
  const [row] = await db
    .select()
    .from(media)
    .where(
      and(
        eq(media.id, id),
        or(visibleMedia(actor), unlocked ? ownPrivate(actor) : undefined),
      ),
    );
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such photo." });
  const albums = await db
    .select({ id: album.id, title: album.title })
    .from(albumItem)
    .innerJoin(album, eq(album.id, albumItem.albumId))
    .where(
      and(
        eq(albumItem.mediaId, id),
        eq(album.workspaceId, actor.workspaceId),
        or(
          eq(album.ownerId, actor.userId),
          sql`${album.workspaceAccess} <> 'none'`,
        ),
      ),
    )
    .orderBy(asc(album.title));
  const own = row.ownerId === actor.userId;
  const owner = own
    ? null
    : (await workspaceMembers(db, actor.workspaceId)).find(
        (member) => member.userId === row.ownerId,
      );
  return {
    id: row.id,
    kind: row.kind,
    fileName: row.fileName,
    mime: row.mime,
    size: row.size,
    width: row.width,
    height: row.height,
    durationMs: row.durationMs,
    takenAt: row.takenAt,
    latitude: row.latitude,
    longitude: row.longitude,
    place: row.place,
    camera: row.camera,
    settings: row.settings,
    description: row.description,
    labels: row.labels,
    favorite: row.favorite,
    deleted: row.deletedAt !== null,
    locked: row.locked,
    albums,
    canEdit: own && !row.locked,
    ownerName: owner ? displayName(owner) : null,
  };
}

export type MediaDetail = Awaited<ReturnType<typeof getDetail>>;

// Every change below works on the person's own photos outside the private collection. Other ids are skipped.
function ownIds(actor: Actor, ids: string[]) {
  return and(
    eq(media.workspaceId, actor.workspaceId),
    eq(media.ownerId, actor.userId),
    eq(media.locked, false),
    inArray(media.id, ids),
  );
}

export async function setFavorite(
  db: DbOrTx,
  actor: Actor,
  ids: string[],
  favorite: boolean,
) {
  await db.update(media).set({ favorite }).where(ownIds(actor, ids));
}

export async function moveToTrash(db: DbOrTx, actor: Actor, ids: string[]) {
  await db
    .update(media)
    .set({ deletedAt: new Date() })
    .where(and(ownIds(actor, ids), isNull(media.deletedAt)));
}

export async function restore(db: DbOrTx, actor: Actor, ids: string[]) {
  await db.update(media).set({ deletedAt: null }).where(ownIds(actor, ids));
}

// Only items already in the trash go for good, so one wrong call cannot wipe the library.
export async function deleteForever(db: DbOrTx, actor: Actor, ids?: string[]) {
  const where = and(
    eq(media.workspaceId, actor.workspaceId),
    eq(media.ownerId, actor.userId),
    isNotNull(media.deletedAt),
    ids ? inArray(media.id, ids) : undefined,
  );
  const gone = await db.delete(media).where(where).returning({ id: media.id });
  await Promise.all(gone.map((row) => removeMediaFiles(row.id)));
  return gone.length;
}

// Runs on a timer for every library, so the trash never grows without end.
export async function purgeExpiredTrash(db: DbOrTx, now = new Date()) {
  const cutoff = new Date(now.getTime() - TRASH_DAYS * 24 * 60 * 60 * 1000);
  const gone = await db
    .delete(media)
    .where(lt(media.deletedAt, cutoff))
    .returning({ id: media.id });
  await Promise.all(gone.map((row) => removeMediaFiles(row.id)));
  return gone.length;
}

export function cleanLabels(labels: string[]) {
  return [
    ...new Set(
      labels.map((label) => label.trim().toLowerCase()).filter(Boolean),
    ),
  ].slice(0, 40);
}

export async function updateInfo(
  db: DbOrTx,
  actor: Actor,
  id: string,
  change: { description?: string; labels?: string[]; place?: string | null },
) {
  const [row] = await db
    .update(media)
    .set({
      ...(change.description === undefined
        ? {}
        : { description: change.description.trim() }),
      ...(change.labels === undefined
        ? {}
        : { labels: cleanLabels(change.labels) }),
      ...(change.place === undefined
        ? {}
        : { place: change.place?.trim() || null }),
    })
    .where(ownIds(actor, [id]))
    .returning({ id: media.id });
  if (!row)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No such photo in your library.",
    });
}
