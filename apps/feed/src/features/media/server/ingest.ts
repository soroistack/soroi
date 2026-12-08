import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { rename, rm, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import type { MediaKind } from "~/features/media/server/schema";
import type { DbOrTx } from "~/platform/db";
import sharp from "sharp";
import { media } from "~/features/media/server/schema";
import {
  displayPath,
  ensureFolder,
  mediaFolder,
  originalPath,
  posterPath,
  removeMediaFiles,
  uploadsFolder,
} from "~/features/media/server/storage";
import { env } from "~/platform/env";

const run = promisify(execFile);

export const MAX_BYTES: Record<MediaKind, number> = {
  image: 30 * 1024 * 1024,
  video: 300 * 1024 * 1024,
};
const DISPLAY_WIDTH = 1600;

// Browsers send no type, or a generic one, for some HEIC and video files.
const TYPES_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};

export function mediaType(fileName: string, declared: string) {
  const type =
    declared.startsWith("image/") || declared.startsWith("video/")
      ? declared
      : TYPES_BY_EXTENSION[extname(fileName).toLowerCase()];
  if (!type || type === "image/svg+xml") return null;
  return {
    mime: type,
    kind: type.startsWith("video/") ? ("video" as const) : ("image" as const),
  };
}

async function ffmpegFrame(path: string, atSeconds: number) {
  const { stdout } = await run(
    env.FFMPEG_PATH,
    [
      "-v",
      "error",
      "-ss",
      String(atSeconds),
      "-i",
      path,
      "-frames:v",
      "1",
      "-f",
      "image2pipe",
      "-vcodec",
      "png",
      "-",
    ],
    { encoding: "buffer", maxBuffer: 128 * 1024 * 1024 },
  );
  if (!stdout.length) throw new Error("ffmpeg gave no frame");
  return stdout;
}

// The upright size of a video. Phones store portrait videos as landscape with a rotation.
async function videoSize(path: string) {
  const { stdout } = await run(env.FFPROBE_PATH, [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height:stream_side_data=rotation",
    "-of",
    "json",
    path,
  ]);
  const data = JSON.parse(stdout) as {
    streams?: {
      width?: number;
      height?: number;
      side_data_list?: { rotation?: number }[];
    }[];
  };
  const stream = data.streams?.[0];
  if (!stream?.width || !stream.height) return null;
  const rotation = Math.abs(stream.side_data_list?.[0]?.rotation ?? 0) % 180;
  return rotation === 90
    ? { width: stream.height, height: stream.width }
    : { width: stream.width, height: stream.height };
}

async function writeDisplay(input: string | Buffer, id: string) {
  const source = sharp(input, { animated: true, failOn: "none" });
  const meta = await source.metadata();
  const animated = (meta.pages ?? 1) > 1;
  await source
    .rotate()
    .resize({ width: DISPLAY_WIDTH, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(displayPath(id));
  const out = await sharp(displayPath(id)).metadata();
  return {
    width: out.width,
    height: out.pageHeight ?? out.height,
    animated,
  };
}

export type IngestResult =
  | { status: "ok"; id: string; kind: MediaKind; width: number; height: number }
  | { status: "unsupported" }
  | { status: "too-big"; limit: number }
  | { status: "unreadable" };

// Streams one upload to disk, makes the display copy or the poster, and adds a media row without a post.
export async function ingest(
  db: DbOrTx,
  input: {
    body: NodeJS.ReadableStream | AsyncIterable<Uint8Array>;
    fileName: string;
    declaredType: string;
    ownerId: string;
  },
): Promise<IngestResult> {
  const type = mediaType(input.fileName, input.declaredType);
  if (!type) return { status: "unsupported" };
  const limit = MAX_BYTES[type.kind];
  await ensureFolder(uploadsFolder());
  const temp = join(uploadsFolder(), `${randomUUID()}.part`);
  let bytes = 0;
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      bytes += chunk.length;
      if (bytes > limit) done(new Error("too-big"));
      else done(null, chunk);
    },
  });
  try {
    await pipeline(input.body, counter, createWriteStream(temp));
  } catch (error) {
    await rm(temp, { force: true });
    if (error instanceof Error && error.message === "too-big")
      return { status: "too-big", limit };
    throw error;
  }

  const id = randomUUID();
  await ensureFolder(mediaFolder(id));
  await rename(temp, originalPath(id));
  try {
    let size: { width?: number; height?: number; animated: boolean } | null;
    if (type.kind === "image") {
      size = await writeDisplay(originalPath(id), id).catch(async () =>
        // HEIC and other files the sharp build cannot read: one frame through ffmpeg.
        writeDisplay(await ffmpegFrame(originalPath(id), 0), id),
      );
    } else {
      const probed = await videoSize(originalPath(id));
      const frame = await ffmpegFrame(originalPath(id), 0.5).catch(() =>
        ffmpegFrame(originalPath(id), 0),
      );
      await writeFile(
        posterPath(id),
        await sharp(frame)
          .resize({ width: DISPLAY_WIDTH, withoutEnlargement: true })
          .webp({ quality: 78 })
          .toBuffer(),
      );
      size = probed ? { ...probed, animated: false } : null;
    }
    if (!size?.width || !size.height) throw new Error("no size");
    await db.insert(media).values({
      id,
      ownerId: input.ownerId,
      kind: type.kind,
      mime: type.mime,
      width: size.width,
      height: size.height,
      bytes,
      animated: size.animated,
    });
    return {
      status: "ok",
      id,
      kind: type.kind,
      width: size.width,
      height: size.height,
    };
  } catch {
    await removeMediaFiles(id);
    return { status: "unreadable" };
  }
}
