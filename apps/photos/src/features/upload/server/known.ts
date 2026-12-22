import { stat } from "node:fs/promises";
import type { Db } from "~/platform/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { media } from "~/features/media/server/schema";
import { originalPath } from "~/features/media/server/storage";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const MAX_HASHES = 1000;
const HASH = /^[0-9a-f]{64}$/;

// Trashed and Private items count as known, so a sync app never brings back what the person removed.
export async function findKnown(
  database: Db,
  ownerId: string,
  hashes: string[],
) {
  if (!hashes.length) return [];
  const rows = await database
    .select({ sha256: media.sha256 })
    .from(media)
    .where(and(eq(media.ownerId, ownerId), inArray(media.sha256, hashes)));
  return rows.map((row) => row.sha256);
}

// The phone app deletes its own copy only of these: not in the trash, and the whole original is on
// this disk.
export async function findStored(
  database: Db,
  ownerId: string,
  hashes: string[],
) {
  if (!hashes.length) return [];
  const rows = await database
    .select({ id: media.id, sha256: media.sha256, size: media.size })
    .from(media)
    .where(
      and(
        eq(media.ownerId, ownerId),
        inArray(media.sha256, hashes),
        isNull(media.deletedAt),
      ),
    );
  const stored: string[] = [];
  for (const row of rows) {
    const original = await stat(originalPath(row.id)).catch(() => null);
    if (original?.size === row.size) stored.push(row.sha256);
  }
  return stored;
}

// The desktop app hashes its files first and asks which ones the library has, so it sends only new ones.
export async function receiveKnown(request: Request) {
  const user = await auth.user();
  if (!user)
    return Response.json({ message: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    hashes?: unknown;
    stored?: unknown;
  } | null;
  const hashes = Array.isArray(body?.hashes) ? body.hashes : null;
  if (
    !hashes ||
    hashes.length > MAX_HASHES ||
    !hashes.every((hash) => typeof hash === "string" && HASH.test(hash))
  )
    return Response.json(
      { message: `Send up to ${MAX_HASHES} SHA-256 hashes in hex.` },
      { status: 400 },
    );
  const find = body?.stored === true ? findStored : findKnown;
  return Response.json({ known: await find(db, user.id, hashes) });
}
