import { readJson, removeJson, writeJson } from "~/features/backup/disk";

// What this phone has backed up: per asset of the phone's library, the SHA-256 of each file it sent
// (two for a Live Photo). An asset in here is never read again, so later edits on the phone stay
// on the phone. "Free up space" checks these hashes with the server before it deletes anything.

type Ledger = {
  done: Record<string, string[]>;
  /** Assets the server will never take, with its reason. */
  refused: Record<string, string>;
  /** When the last pass found nothing left to do. */
  lastComplete: number | null;
};

const FILE = "backup-ledger.json";

let ledger: Ledger | null = null;

function load(): Ledger {
  ledger ??= readJson<Ledger>(FILE, {
    done: {},
    refused: {},
    lastComplete: null,
  });
  return ledger;
}

export function isHandled(assetId: string) {
  const { done, refused } = load();
  return assetId in done || assetId in refused;
}

export function hashesOf(assetId: string) {
  return load().done[assetId] ?? null;
}

export function markDone(assetId: string, hashes: string[]) {
  load().done[assetId] = hashes;
}

export function markRefused(assetId: string, message: string) {
  load().refused[assetId] = message;
}

export function refusedCount() {
  return Object.keys(load().refused).length;
}

export function markComplete(at = Date.now()) {
  load().lastComplete = at;
}

export function lastComplete() {
  return load().lastComplete;
}

export function saveLedger() {
  if (ledger) writeJson(FILE, ledger);
}

/** A new person signs in, or the person signs out. Their library is not this one. */
export function forgetLedger() {
  ledger = null;
  removeJson(FILE);
}
