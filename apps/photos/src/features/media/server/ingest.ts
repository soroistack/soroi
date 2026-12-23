import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { extname, join } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { FileMeta } from "~/features/media/server/metadata";
import type { Db } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { wallClockIn } from "~/features/media/dates";
import { readPhotoMeta, readVideoMeta } from "~/features/media/server/metadata";
import { media } from "~/features/media/server/schema";
import {
  ensureFolder,
  hasWholeOriginal,
  mediaFolder,
  originalPath,
  removeMediaFiles,
  uploadsFolder,
} from "~/features/media/server/storage";
import {
  makePhotoCopies,
  makeVideoCopies,
} from "~/features/media/server/thumbnails";

export const MAX_UPLOAD_BYTES = 8 * 1024 ** 3;

// Browsers send no type, or a generic one, for RAW and some HEIC and video files.
const TYPES_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".dng": "image/x-adobe-dng",
  ".cr2": "image/x-canon-cr2",
  ".cr3": "image/x-canon-cr3",
  ".nef": "image/x-nikon-nef",
  ".arw": "image/x-sony-arw",
  ".raf": "image/x-fuji-raf",
  ".orf": "image/x-olympus-orf",
  ".rw2": "image/x-panasonic-rw2",
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".3gp": "video/3gpp",
};

export function mediaType(fileName: string, declared: string) {
  const byExtension = TYPES_BY_EXTENSION[extname(fileName).toLowerCase()];
  const type =
    declared.startsWith("image/") || declared.startsWith("video/")
      ? declared
      : byExtension;
  if (!type) return null;
  return {
    mime: type,
    kind: type.startsWith("video/") ? ("video" as const) : ("photo" as const),
  };
}

export type IngestInput = {
  body: NodeJS.ReadableStream | AsyncIterable<Uint8Array>;
  fileName: string;
  declaredType: string;
  // The file's own modified time. The last guess for the date, after EXIF.
  lastModified: Date | null;
  timeZone: string;
  ownerId: string;
  // The hash the sender read before the upload. Other bytes are refused: the file changed on the
  // way or arrived cut.
  expectedSha256?: string | null;
  // The seed sets these: its sample pictures have no EXIF.
  id?: string;
  overrides?: Partial<FileMeta> & {
    place?: string;
    description?: string;
    labels?: string[];
    favorite?: boolean;
  };
};

export type IngestResult =
  | { status: "added" | "duplicate"; id: string; sha256: string }
  | { status: "unsupported" | "too-big" | "changed" };

class TooBigError extends Error {}

// Streams the upload to disk while hashing it, so a large video never sits in memory.
async function receive(body: IngestInput["body"], target: string) {
  const hash = createHash("sha256");
  let size = 0;
  const meter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      if (size > MAX_UPLOAD_BYTES) return done(new TooBigError());
      hash.update(chunk);
      done(null, chunk);
    },
  });
  // flush: the phone may delete its copy after the answer, so the bytes must survive a power cut.
  await pipeline(body, meter, createWriteStream(target, { flush: true }));
  return { sha256: hash.digest("hex"), size };
}

export async function ingest(
  db: Db,
  input: IngestInput,
): Promise<IngestResult> {
  const type = mediaType(input.fileName, input.declaredType);
  if (!type) return { status: "unsupported" };

  await ensureFolder(uploadsFolder());
  const temp = join(uploadsFolder(), randomUUID());
  let received: { sha256: string; size: number };
  try {
    received = await receive(input.body, temp);
  } catch (error) {
    await rm(temp, { force: true });
    if (error instanceof TooBigError) return { status: "too-big" };
    throw error;
  }

  if (input.expectedSha256 && input.expectedSha256 !== received.sha256) {
    await rm(temp, { force: true });
    return { status: "changed" };
  }

  // The same file uploads once per person. A copy in the trash comes back instead.
  const owner = eq(media.ownerId, input.ownerId);
  const [existing] = await db
    .select({ id: media.id, deletedAt: media.deletedAt })
    .from(media)
    .where(and(owner, eq(media.sha256, received.sha256)));
  if (existing) {
    if (await hasWholeOriginal(existing.id, received.size))
      await rm(temp, { force: true });
    else {
      await ensureFolder(mediaFolder(existing.id));
      await rename(temp, originalPath(existing.id));
    }
    if (existing.deletedAt)
      await db
        .update(media)
        .set({ deletedAt: null })
        .where(eq(media.id, existing.id));
    return {
      status: "duplicate",
      id: existing.id,
      sha256: received.sha256,
    };
  }

  const id = input.id ?? randomUUID();
  await ensureFolder(mediaFolder(id));
  await rename(temp, originalPath(id));
  const path = originalPath(id);

  const meta =
    type.kind === "video"
      ? await readVideoMeta(path, input.timeZone)
      : await readPhotoMeta(path);
  const copies =
    type.kind === "video"
      ? await makeVideoCopies(path, id, meta.durationMs)
      : await makePhotoCopies(path, id);
  const facts = { ...meta, ...input.overrides };
  const takenAt =
    facts.takenAt ??
    wallClockIn(input.lastModified ?? new Date(), input.timeZone);

  const [saved] = await db
    .insert(media)
    .values({
      id,
      ownerId: input.ownerId,
      kind: type.kind,
      fileName: input.fileName.slice(0, 255),
      mime: type.mime,
      size: received.size,
      sha256: received.sha256,
      width: meta.width || copies?.width || 0,
      height: meta.height || copies?.height || 0,
      durationMs: meta.durationMs ?? null,
      takenAt,
      latitude: facts.latitude ?? null,
      longitude: facts.longitude ?? null,
      place: facts.place ?? null,
      camera: facts.camera ?? null,
      settings: JSON.parse(
        JSON.stringify(facts.settings ?? {}),
      ) as FileMeta["settings"],
      description: facts.description ?? "",
      labels: facts.labels ?? [],
      favorite: facts.favorite ?? false,
      hasThumb: copies !== null,
    })
    .onConflictDoNothing()
    .returning({ id: media.id });

  // Two uploads of the same file at once: the first one wins.
  if (!saved) {
    await removeMediaFiles(id);
    const [winner] = await db
      .select({ id: media.id })
      .from(media)
      .where(and(owner, eq(media.sha256, received.sha256)));
    return { status: "duplicate", id: winner!.id, sha256: received.sha256 };
  }
  return { status: "added", id: saved.id, sha256: received.sha256 };
}
