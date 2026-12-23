import type { Account } from "~/features/account/account";
import type { RollItem, RollPart } from "~/features/backup/camera-roll.shared";
import { authHeaders } from "~/features/api/client";
import { sendPart } from "~/features/backup/camera-roll";
import { chunks, uploadOutcome } from "~/features/backup/plan";

// `POST /api/known` and `POST /api/upload`, as the desktop app (soroi-desktop apps/soroi-photos
// api.rs) calls them.

const KNOWN_BATCH = 500;
// fetch on the phone has no time limit of its own, so a silent server would hold up the backup for good.
const KNOWN_TIMEOUT = 30_000;

export class TokenRefused extends Error {}

async function askBatch(
  account: Account,
  hashes: string[],
  stored: boolean,
  signal?: AbortSignal,
) {
  const controller = new AbortController();
  const end = () => controller.abort();
  if (signal?.aborted) end();
  signal?.addEventListener("abort", end, { once: true });
  const timer = setTimeout(end, KNOWN_TIMEOUT);
  try {
    const res = await fetch(`${account.base}/api/known`, {
      method: "POST",
      headers: { ...authHeaders(account), "Content-Type": "application/json" },
      body: JSON.stringify({ hashes, stored }),
      signal: controller.signal,
    });
    if (res.status === 401) throw new TokenRefused("Sign in again.");
    const body = (await res.json().catch(() => null)) as {
      known?: string[];
      message?: string;
    } | null;
    if (!res.ok || !Array.isArray(body?.known))
      throw new Error(body?.message ?? `Soroi Photos answered ${res.status}.`);
    return body.known;
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error("Soroi Photos did not answer.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", end);
  }
}

async function askHashes(
  account: Account,
  hashes: string[],
  stored: boolean,
  signal?: AbortSignal,
) {
  const known = new Set<string>();
  for (const batch of chunks([...new Set(hashes)], KNOWN_BATCH))
    for (const hash of await askBatch(account, batch, stored, signal))
      known.add(hash);
  return known;
}

/** The hashes the library has. Trashed items count, so the backup never brings them back. */
export function knownHashes(
  account: Account,
  hashes: string[],
  signal: AbortSignal,
) {
  return askHashes(account, hashes, false, signal);
}

/** The hashes that are safe on the server: not in the trash, with the whole original on disk. */
export function storedHashes(account: Account, hashes: string[]) {
  return askHashes(account, hashes, true);
}

function timeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export async function uploadPart(
  account: Account,
  item: RollItem,
  part: RollPart,
  hash: string,
  onProgress: (sent: number) => void,
  signal: AbortSignal,
) {
  const { status, body } = await sendPart(
    part,
    `${account.base}/api/upload`,
    {
      ...authHeaders(account),
      "Content-Type": part.mime,
      "x-file-name": encodeURIComponent(part.name),
      "x-content-sha256": hash,
      // The server dates a file without EXIF by it.
      "x-last-modified": String(Math.round(item.created)),
      "x-time-zone": timeZone(),
    },
    onProgress,
    signal,
  );
  return uploadOutcome(status, body, hash);
}
