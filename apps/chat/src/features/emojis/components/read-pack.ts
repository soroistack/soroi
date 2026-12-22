import {
  EMOJI_TYPES,
  MAX_EMOJI_SIZE,
  nameFromFile,
} from "~/features/emojis/emoji-name";
import { sniffImageType } from "~/features/files/file-kind";

export const MAX_PACK_IMAGES = 500;
const MAX_ZIP_SIZE = MAX_PACK_IMAGES * MAX_EMOJI_SIZE;

export type PackItem = {
  id: string;
  file: string;
  name: string;
  image: Blob;
  preview: string;
  error: string | null;
};

export type Pack = {
  items: PackItem[];
  skipped: { file: string; reason: string }[];
};

const NOT_IMAGE = "not a PNG, GIF or WebP";

/** Reads picked images and zips for review. The name comes from the file name: "party-parrot.gif" is :party-parrot:. */
export async function readPack(files: File[]): Promise<Pack> {
  const pack: Pack = { items: [], skipped: [] };
  let admitted = 0;

  function admit(file: string, size: number) {
    const reason = !/\.(png|gif|webp)$/i.test(file)
      ? NOT_IMAGE
      : size > MAX_EMOJI_SIZE
        ? "bigger than 256 KB"
        : admitted >= MAX_PACK_IMAGES
          ? `over ${MAX_PACK_IMAGES} images`
          : null;
    if (reason) pack.skipped.push({ file, reason });
    else admitted++;
    return !reason;
  }

  function add(file: string, bytes: Uint8Array<ArrayBuffer>) {
    const type = EMOJI_TYPES.find((known) => known === sniffImageType(bytes));
    if (!type) {
      pack.skipped.push({ file, reason: NOT_IMAGE });
      return;
    }
    const image = new Blob([bytes], { type });
    pack.items.push({
      id: crypto.randomUUID(),
      file: file.split(/[\\/]/).pop()!,
      name: nameFromFile(file),
      image,
      preview: URL.createObjectURL(image),
      error: null,
    });
  }

  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      if (file.size > MAX_ZIP_SIZE) {
        pack.skipped.push({ file: file.name, reason: "bigger than 125 MB" });
        continue;
      }
      try {
        const images = await unzipImages(file, admit);
        for (const [path, bytes] of Object.entries(images)) add(path, bytes);
      } catch {
        pack.skipped.push({ file: file.name, reason: "not a working zip" });
      }
    } else if (admit(file.name, file.size)) {
      add(file.name, new Uint8Array(await file.arrayBuffer()));
    }
  }
  return pack;
}

// Asks `admit` before it unpacks a file. fflate never writes more than the size the zip states,
// so a zip bomb stops at MAX_PACK_IMAGES files of MAX_EMOJI_SIZE.
async function unzipImages(
  zip: File,
  admit: (path: string, size: number) => boolean,
) {
  const { unzip } = await import("fflate");
  const bytes = new Uint8Array(await zip.arrayBuffer());
  return new Promise<Record<string, Uint8Array<ArrayBuffer>>>(
    (resolve, reject) =>
      unzip(
        bytes,
        {
          filter: ({ name, size, originalSize }) =>
            !name.endsWith("/") &&
            !name.startsWith("__MACOSX/") &&
            !/(^|\/)\.[^./]/.test(name) &&
            admit(name, Math.max(size, originalSize)),
        },
        (error, data) =>
          error
            ? reject(error)
            : resolve(data as Record<string, Uint8Array<ArrayBuffer>>),
      ),
  );
}
