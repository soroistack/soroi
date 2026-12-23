import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { previewPath } from "~/features/media/server/storage";

// Agents get a 1024 px JPEG: big enough to see what is in it, small enough for their context.
export async function readPreviewForAgent(id: string) {
  const source = await readFile(previewPath(id)).catch(() => null);
  if (!source) return null;
  const jpeg = await sharp(source)
    .resize({ width: 1024, height: 1024, fit: "inside" })
    .jpeg({ quality: 78 })
    .toBuffer();
  return { data: jpeg.toString("base64"), mimeType: "image/jpeg" };
}
