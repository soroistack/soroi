import type { Db } from "~/platform/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { media } from "~/features/media/server/schema";
import { hasWholeOriginal } from "~/features/media/server/storage";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const MAX_HASHES = 1000;
const HASH = /^[0-9a-f]{64}$/;

type Row = { id: string; sha256: string; size: number };

async function wholeHash(row: Row) {
  return (await hasWholeOriginal(row.id, row.size)) ? [row.sha256] : [];
}

// Trashed and Private items count as known, so a sync app never brings back what the person removed.
// An item outside the trash without its whole original is not known, so the apps send it again.
export async function findKnown(
  database: Db,
  ownerId: string,
  hashes: string[],
) {
  if (!hashes.length) return [];
  const rows = await database
    .select({
      id: media.id,
      sha256: media.sha256,
      size: media.size,
      deletedAt: media.deletedAt,
    })
    .from(media)
    .where(and(eq(media.ownerId, ownerId), inArray(media.sha256, hashes)));
  const known = await Promise.all(
    rows.map((row) => (row.deletedAt ? [row.sha256] : wholeHash(row))),
  );
  return known.flat();
}

// The phone app deletes its own copy only of these, so a trashed item does not count.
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
  return (await Promise.all(rows.map(wholeHash))).flat();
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
