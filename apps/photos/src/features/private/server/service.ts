import type { MediaItem } from "~/features/media/media-item";
import type { Actor } from "~/features/media/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { album, albumItem } from "~/features/albums/server/schema";
import { media } from "~/features/media/server/schema";
import {
  itemColumns,
  ownLibrary,
  ownPrivate,
} from "~/features/media/server/service";
import { removeMediaFiles } from "~/features/media/server/storage";
import {
  hashPassword,
  MIN_PASSWORD_LENGTH,
  verifyPassword,
} from "~/features/private/server/password";
import { privateVault } from "~/features/private/server/schema";

function vaultOf(actor: Actor) {
  return eq(privateVault.ownerId, actor.userId);
}

export async function hasPassword(db: DbOrTx, actor: Actor) {
  const [row] = await db
    .select({ ownerId: privateVault.ownerId })
    .from(privateVault)
    .where(vaultOf(actor));
  return row !== undefined;
}

// The first password only. There is no reset yet: a forgotten password keeps the items locked.
export async function createPassword(
  db: DbOrTx,
  actor: Actor,
  password: string,
) {
  if (password.length < MIN_PASSWORD_LENGTH)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
    });
  const [row] = await db
    .insert(privateVault)
    .values({
      ownerId: actor.userId,
      passwordHash: await hashPassword(password),
    })
    .onConflictDoNothing()
    .returning({ ownerId: privateVault.ownerId });
  if (!row)
    throw new TRPCError({
      code: "CONFLICT",
      message: "Private already has a password.",
    });
}

const MAX_TRIES = 10;
const TRIES_WINDOW_MS = 15 * 60_000;
const tries = new Map<string, number[]>();

function countTry(userId: string) {
  const now = Date.now();
  const recent = (tries.get(userId) ?? []).filter(
    (time) => now - time < TRIES_WINDOW_MS,
  );
  if (recent.length >= MAX_TRIES)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many wrong passwords. Try again in 15 minutes.",
    });
  tries.set(userId, [...recent, now]);
}

export async function checkPassword(
  db: DbOrTx,
  actor: Actor,
  password: string,
) {
  countTry(actor.userId);
  const [row] = await db
    .select({ hash: privateVault.passwordHash })
    .from(privateVault)
    .where(vaultOf(actor));
  const correct = row ? await verifyPassword(password, row.hash) : false;
  if (correct) tries.delete(actor.userId);
  return correct;
}

export function privateItems(db: DbOrTx, actor: Actor): Promise<MediaItem[]> {
  return db
    .select(itemColumns)
    .from(media)
    .where(ownPrivate(actor))
    .orderBy(desc(media.takenAt), desc(media.id));
}

// Private items leave every album, so no shared or public album can show them.
export async function moveIn(db: DbOrTx, actor: Actor, ids: string[]) {
  if (!(await hasPassword(db, actor)))
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Set a password for Private first.",
    });
  return db.transaction(async (tx) => {
    const moved = await tx
      .update(media)
      .set({ locked: true })
      .where(and(ownLibrary(actor), inArray(media.id, ids)))
      .returning({ id: media.id });
    const movedIds = moved.map((row) => row.id);
    if (movedIds.length) {
      await tx.delete(albumItem).where(inArray(albumItem.mediaId, movedIds));
      await tx
        .update(album)
        .set({ coverId: null })
        .where(inArray(album.coverId, movedIds));
    }
    return movedIds.length;
  });
}

export async function moveOut(db: DbOrTx, actor: Actor, ids: string[]) {
  const moved = await db
    .update(media)
    .set({ locked: false })
    .where(and(ownPrivate(actor), inArray(media.id, ids)))
    .returning({ id: media.id });
  return moved.length;
}

// Private items skip the trash, which anyone at the computer can open.
export async function deletePrivate(db: DbOrTx, actor: Actor, ids: string[]) {
  const gone = await db
    .delete(media)
    .where(and(ownPrivate(actor), inArray(media.id, ids)))
    .returning({ id: media.id });
  await Promise.all(gone.map((row) => removeMediaFiles(row.id)));
  return gone.length;
}
