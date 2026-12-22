import type { Account } from "~/features/account/account";
import type { File } from "expo-file-system";
import { UploadType } from "expo-file-system";
import { authHeaders } from "~/features/api/client";
import { chunks, uploadOutcome } from "~/features/backup/plan";

// `POST /api/known` and `POST /api/upload`, as the desktop app (soroi-desktop apps/soroi-photos
// api.rs) calls them.

const KNOWN_BATCH = 500;

export class TokenRefused extends Error {}

/**
 * The hashes the library has. `skipTrash` leaves out items in the Soroi trash, so "Free up space"
 * never deletes the phone's only copy of something that is about to go.
 */
export async function knownHashes(
  account: Account,
  hashes: string[],
  skipTrash = false,
) {
  const known = new Set<string>();
  for (const batch of chunks([...new Set(hashes)], KNOWN_BATCH)) {
    const res = await fetch(`${account.base}/api/known`, {
      method: "POST",
      headers: { ...authHeaders(account), "Content-Type": "application/json" },
      body: JSON.stringify({ hashes: batch, skipTrash }),
    });
    if (res.status === 401) throw new TokenRefused("Sign in again.");
    const body = (await res.json().catch(() => null)) as {
      known?: string[];
      message?: string;
    } | null;
    if (!res.ok || !body?.known)
      throw new Error(body?.message ?? `Soroi Photos answered ${res.status}.`);
    for (const hash of body.known) known.add(hash);
  }
  return known;
}

export type Upload = {
  file: File;
  name: string;
  mime: string;
  /** Milliseconds since 1970. The server dates a file without EXIF by it. */
  takenAt: number;
};

function timeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * Sends one file as the raw body. On iOS it goes through a background URL session, so it keeps
 * going for a while when the app leaves the screen.
 */
export async function uploadFile(
  account: Account,
  upload: Upload,
  onProgress: (sent: number) => void,
  signal: AbortSignal,
) {
  const result = await upload.file.upload(`${account.base}/api/upload`, {
    httpMethod: "POST",
    uploadType: UploadType.BINARY_CONTENT,
    mimeType: upload.mime,
    headers: {
      ...authHeaders(account),
      "Content-Type": upload.mime,
      "x-file-name": encodeURIComponent(upload.name),
      "x-last-modified": String(Math.round(upload.takenAt)),
      "x-time-zone": timeZone(),
    },
    sessionType: "background",
    onProgress: ({ bytesSent }) => onProgress(bytesSent),
    signal,
  });
  return uploadOutcome(result.status, result.body);
}
