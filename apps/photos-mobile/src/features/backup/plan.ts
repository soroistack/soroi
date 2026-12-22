// Pure rules of the backup, kept apart from Expo so the tests can run them.

// The server's list (apps/photos `TYPES_BY_EXTENSION` in ingest.ts). It refuses other files.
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

export function mimeOf(name: string) {
  return TYPES[extensionOf(name)] ?? null;
}

/**
 * The file name of a Live Photo's video. It takes the photo's name with the video's extension
 * (IMG_0001.HEIC and IMG_0001.MOV), as a camera import has them, so the server can pair them later.
 */
export function liveVideoName(photoName: string, videoName: string) {
  const extension = extensionOf(videoName) || "mov";
  return `${baseOf(photoName)}.${extension.toUpperCase()}`;
}

/** Wi-Fi only allows Wi-Fi and a cable. Off, any connection works. */
export function networkAllows(type: string | undefined, wifiOnly: boolean) {
  if (!wifiOnly) return true;
  return type === "WIFI" || type === "ETHERNET";
}

/** Splits a list into runs of `size`. */
export function chunks<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

/** What the server did with one upload, from its status and body. */
export function uploadOutcome(status: number, body: string) {
  let parsed: { status?: string; message?: string } = {};
  try {
    parsed = JSON.parse(body) as typeof parsed;
  } catch {
    // An HTML error page from a proxy.
  }
  if (status === 200 && (parsed.status === "added" || parsed.status === "duplicate"))
    return { kind: "done" as const, added: parsed.status === "added" };
  if (status === 401) return { kind: "signed-out" as const };
  // The server will never take this file, so the backup stops asking.
  if (status === 413 || status === 415)
    return {
      kind: "refused" as const,
      message: parsed.message ?? "Soroi Photos does not take this file.",
    };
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

/** The one line on top of the library. */
export function headline(phase: Phase, waiting: number, message: string | null) {
  const left =
    waiting === 1 ? "1 item left" : `${waiting.toLocaleString("en")} items left`;
  switch (phase) {
    case "off":
      return "Backup is off";
    case "scanning":
      return "Looking for new photos…";
    case "uploading":
      return `Backing up · ${left}`;
    case "waiting-wifi":
      return waiting ? `Waiting for Wi-Fi · ${left}` : "Waiting for Wi-Fi";
    case "offline":
      return waiting ? `Offline · ${left}` : "Offline";
    case "no-permission":
      return "Photos needs access to your photos";
    case "error":
      return message ?? "Backup stopped. It tries again soon.";
    case "idle":
      return waiting ? `${left} to back up` : "Backed up";
  }
}
