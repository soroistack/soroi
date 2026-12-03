import type { ImageFile } from "~/features/sync/api";
import { randomUUID } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";

// Images added on this phone are `local:<file>` in the doc until sync uploads them.
// Server images (`/files/<id>`) are downloaded once and kept, so pages open offline.
const localDir = new Directory(Paths.document, "images");
const remoteDir = new Directory(Paths.document, "server-images");

function ensure(dir: Directory) {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
}

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  heic: "image/heic",
};

function extension(name: string) {
  return (name.split(".").pop() ?? "").toLowerCase();
}

/** Copies a picked photo into the app and returns its doc source. */
export async function keepImage(uri: string, mime?: string | null) {
  ensure(localDir);
  const fromUri = MIME[extension(uri)] ? extension(uri) : "jpg";
  const ext = Object.entries(MIME).find(([, m]) => m === mime)?.[0] ?? fromUri;
  const name = `${randomUUID()}.${ext}`;
  await new File(uri).copy(new File(localDir, name));
  return `local:${name}`;
}

export function localImageFile(src: string): ImageFile | null {
  if (!src.startsWith("local:")) return null;
  const name = src.slice("local:".length);
  const file = new File(localDir, name);
  if (!file.exists) return null;
  return { uri: file.uri, name, mime: MIME[extension(name)] ?? "image/jpeg" };
}

function remoteFile(src: string) {
  return new File(remoteDir, src.replace(/^\/files\//, ""));
}

/** The address an image loads from on this phone. Server images not downloaded yet load from the server. */
export function imageUri(src: string, base: string | null) {
  if (src.startsWith("local:"))
    return new File(localDir, src.slice("local:".length)).uri;
  if (src.startsWith("/files/")) {
    const file = remoteFile(src);
    if (file.exists || !base) return file.uri;
    return base + src;
  }
  return src;
}

/** The doc source for an address from `imageUri`. */
export function imageSrc(uri: string, base: string | null) {
  const local = new File(localDir, "x").uri.slice(0, -1);
  const remote = new File(remoteDir, "x").uri.slice(0, -1);
  if (uri.startsWith(local)) return `local:${uri.slice(local.length)}`;
  if (uri.startsWith(remote)) return `/files/${uri.slice(remote.length)}`;
  if (base && uri.startsWith(`${base}/files/`)) return uri.slice(base.length);
  return uri;
}

/** Downloads server images that are not on this phone yet. Errors wait for the next sync. */
export async function cacheImages(srcs: string[], base: string, token: string) {
  ensure(remoteDir);
  for (const src of srcs) {
    if (!/^\/files\/[0-9a-f-]{36}$/.test(src)) continue;
    const file = remoteFile(src);
    if (file.exists) continue;
    try {
      await File.downloadFileAsync(base + src, file, {
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // The image shows from the server address until a later sync downloads it.
    }
  }
}
