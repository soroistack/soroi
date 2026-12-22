// Pure rules of the backup, kept apart from Expo so the tests can run them.

// The server's list (apps/photos `TYPES_BY_EXTENSION` in ingest.ts).
const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  tif: "image/tiff",
  tiff: "image/tiff",
  dng: "image/x-adobe-dng",
  cr2: "image/x-canon-cr2",
  cr3: "image/x-canon-cr3",
  nef: "image/x-nikon-nef",
  arw: "image/x-sony-arw",
  raf: "image/x-fuji-raf",
  orf: "image/x-olympus-orf",
  rw2: "image/x-panasonic-rw2",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  "3gp": "video/3gpp",
};

/** The server takes files up to 8 GB. */
export const MAX_BYTES = 8 * 1024 ** 3;

function extensionOf(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function baseOf(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/** The type to send. The server takes any photo or video type, so an unknown extension still goes. */
export function mimeOf(name: string, kind: "photo" | "video") {
  return (
    TYPES[extensionOf(name)] ??
    (kind === "video" ? "video/unknown" : "image/unknown")
  );
}

/** The name of an edited version, next to its original: IMG_0001.HEIC and IMG_0001-edited.JPG. */
export function editedName(name: string, editedUri: string) {
  const extension = extensionOf(editedUri) || extensionOf(name);
  return `${baseOf(name)}-edited.${extension.toUpperCase()}`;
}

/**
 * The file name of a Live Photo's video. It takes the photo's name with the video's extension
 * (IMG_0001.HEIC and IMG_0001.MOV), as a camera import has them, so the server can pair them later.
 */
export function liveVideoName(photoName: string, videoName: string) {
  const extension = extensionOf(videoName) || "mov";
  return `${baseOf(photoName)}.${extension.toUpperCase()}`;
}

/** Wi-Fi only never uses mobile data. */
export function networkAllows(
  connection: "none" | "wifi" | "mobile",
  wifiOnly: boolean,
) {
  return connection === "wifi" || (connection === "mobile" && !wifiOnly);
}

/** Splits a list into runs of `size`. */
export function chunks<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

/** How long a file waits after `tries` failed uploads: a minute, then twice as long, up to 6 hours. */
export function retryDelay(tries: number) {
  return Math.min(60_000 * 2 ** (tries - 1), 6 * 60 * 60_000);
}

/**
 * What the server did with one upload. Only an answer that names the hash of the file counts as
 * backed up: a Wi-Fi login page also answers 200.
 */
export function uploadOutcome(status: number, body: string, hash: string) {
  let parsed: { status?: string; sha256?: string; message?: string } = {};
  try {
    parsed = JSON.parse(body) as typeof parsed;
  } catch {
    // An HTML page from a proxy or a Wi-Fi login.
  }
  if (
    status === 200 &&
    parsed.sha256 === hash &&
    (parsed.status === "added" || parsed.status === "duplicate")
  )
    return { kind: "done" as const };
  if (status === 401) return { kind: "signed-out" as const };
  // Only the server's own answer is final. A proxy with a lower size limit also sends 413.
  if ((status === 413 || status === 415) && parsed.message)
    return { kind: "refused" as const, message: parsed.message };
  return {
    kind: "failed" as const,
    message: parsed.message ?? `Soroi Photos answered ${status}.`,
  };
}

export type Phase =
  | "off"
  | "idle"
  | "scanning"
  | "uploading"
  | "waiting-wifi"
  | "offline"
  | "no-permission"
  | "error";

function itemsLeft(count: number) {
  return count === 1
    ? "1 item left"
    : `${count.toLocaleString("en")} items left`;
}

/** The one line that says what the backup does. */
export function headline(phase: Phase, waiting: number) {
  const left = waiting ? ` · ${itemsLeft(waiting)}` : "";
  switch (phase) {
    case "off":
      return `Backup is off${left}`;
    case "scanning":
      return "Looking for new photos";
    case "uploading":
      return `Backing up${left}`;
    case "waiting-wifi":
      return `Waiting for Wi-Fi${left}`;
    case "offline":
      return `No connection${left}`;
    case "no-permission":
      return "Photos needs access to your photos";
    case "error":
      return `Trying again soon${left}`;
    case "idle":
      return waiting ? itemsLeft(waiting) : "Everything is backed up";
  }
}

export function sizeLabel(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
