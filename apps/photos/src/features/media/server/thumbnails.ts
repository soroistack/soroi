import { execFile } from "node:child_process";
import { promisify } from "node:util";
import exifr from "exifr";
import sharp from "sharp";
import { previewPath, thumbPath } from "~/features/media/server/storage";
import { env } from "~/platform/env";

const run = promisify(execFile);

// The grid shows rows about 240 px high, so 480 px covers 2x screens. The viewer gets 2048 px.
const THUMB_HEIGHT = 480;
const PREVIEW_SIZE = 2048;

// One frame as PNG. ffmpeg reads videos and HEIC photos that the sharp build cannot.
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
    { encoding: "buffer", maxBuffer: 256 * 1024 * 1024 },
  );
  if (!stdout.length) throw new Error("ffmpeg gave no frame");
  return stdout;
}

async function writeCopies(input: string | Buffer, id: string) {
  // rotate() turns the picture upright from its EXIF orientation.
  const upright = await sharp(input, { failOn: "none" })
    .rotate()
    .toBuffer({ resolveWithObject: true });
  await Promise.all([
    sharp(upright.data)
      .resize({ height: THUMB_HEIGHT, withoutEnlargement: true })
      .webp({ quality: 72 })
      .toFile(thumbPath(id)),
    sharp(upright.data)
      .resize({
        width: PREVIEW_SIZE,
        height: PREVIEW_SIZE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 84 })
      .toFile(previewPath(id)),
  ]);
  return { width: upright.info.width, height: upright.info.height };
}

// Returns the upright size, or null when no tool could read the picture (a RAW file without a preview).
export async function makePhotoCopies(path: string, id: string) {
  const sources: (() => Promise<string | Buffer>)[] = [
    async () => path,
    () => ffmpegFrame(path, 0),
    async () => {
      const embedded = await exifr.thumbnail(path);
      if (!embedded) throw new Error("no embedded preview");
      return Buffer.from(embedded);
    },
  ];
  for (const source of sources) {
    try {
      return await writeCopies(await source(), id);
    } catch {
      // The next tool may read it.
    }
  }
  return null;
}

// The poster frame comes from one second in, past black first frames.
export async function makeVideoCopies(
  path: string,
  id: string,
  durationMs: number | undefined,
) {
  const at = durationMs && durationMs > 2000 ? 1 : 0;
  try {
    return await writeCopies(await ffmpegFrame(path, at), id);
  } catch {
    return null;
  }
}
