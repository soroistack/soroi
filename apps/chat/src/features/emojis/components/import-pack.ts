import { uploadEmoji } from "~/features/emojis/components/upload-emoji";
import {
  EMOJI_NAME,
  MAX_EMOJI_SIZE,
  nameFromFile,
} from "~/features/emojis/emoji-name";

export const MAX_PACK_FILES = 500;

export type PackResult = {
  added: string[];
  skipped: { file: string; reason: string }[];
};

const IMAGE = /\.(png|gif|webp)$/i;

// Unpacks the zip in the browser and uploads each image on its own, so one bad file skips only itself.
// The name comes from the file name: "party-parrot.gif" is :party-parrot:.
export async function importPack(
  zip: File,
  onProgress: (done: number, total: number) => void,
): Promise<PackResult> {
  const { unzip } = await import("fflate");
  const bytes = new Uint8Array(await zip.arrayBuffer());
  const files = await new Promise<Record<string, Uint8Array>>(
    (resolve, reject) =>
      unzip(
        bytes,
        {
          filter: (file) =>
            !file.name.endsWith("/") &&
            !file.name.startsWith("__MACOSX/") &&
            !/(^|\/)\./.test(file.name),
        },
        (error, data) =>
          error ? reject(new Error("This is not a zip file.")) : resolve(data),
      ),
  );
  const result: PackResult = { added: [], skipped: [] };
  const images = Object.entries(files).filter(([path]) => {
    if (IMAGE.test(path)) return true;
    result.skipped.push({ file: path, reason: "not a PNG, GIF or WebP" });
    return false;
  });
  if (images.length > MAX_PACK_FILES) {
    for (const [path] of images.slice(MAX_PACK_FILES))
      result.skipped.push({
        file: path,
        reason: `over ${MAX_PACK_FILES} files`,
      });
    images.length = MAX_PACK_FILES;
  }
  let done = 0;
  onProgress(done, images.length);
  for (const [path, data] of images) {
    const name = nameFromFile(path);
    if (!EMOJI_NAME.test(name))
      result.skipped.push({ file: path, reason: "no usable name" });
    else if (data.length > MAX_EMOJI_SIZE)
      result.skipped.push({ file: path, reason: "bigger than 256 KB" });
    else {
      try {
        await uploadEmoji(name, new Blob([data as Uint8Array<ArrayBuffer>]));
        result.added.push(name);
      } catch (error) {
        result.skipped.push({
          file: path,
          reason: error instanceof Error ? error.message : "did not upload",
        });
      }
    }
    onProgress(++done, images.length);
  }
  return result;
}
