import type { RollItem } from "~/features/backup/camera-roll.shared";
import { readJson, writeJson } from "~/features/backup/disk";

// What this phone has backed up for one person. An item counts only while the phone's modified time
// is the one it was backed up with, so an edited photo is read and backed up again.

type Done = {
  /** The SHA-256 of each file of the item, as the server confirmed it. */
  hashes: string[];
  bytes: number;
  modified: number;
  /** A file that is made new on each read, so the phone's copy can never be checked again. */
  exported: boolean;
};

type Ledger = {
  owner: string | null;
  done: Record<string, Done>;
  /** Items the server will never take, with its reason. */
  refused: Record<string, { reason: string; modified: number }>;
};

const FILE = "backup-ledger.json";

let ledger: Ledger | null = null;

function load(): Ledger {
  ledger ??= readJson<Ledger>(FILE, { owner: null, done: {}, refused: {} });
  return ledger;
}

/** Starts empty for a new person: their library is not the one before. Returns true if it did. */
export function claimLedger(owner: string) {
  if (load().owner === owner) return false;
  ledger = { owner, done: {}, refused: {} };
  saveLedger();
  return true;
}

export function doneFor(item: RollItem) {
  const entry = load().done[item.id];
  return entry?.modified === item.modified ? entry : null;
}

export function refusalOf(item: RollItem) {
  const entry = load().refused[item.id];
  return entry?.modified === item.modified ? entry.reason : null;
}

export function markDone(item: RollItem, done: Omit<Done, "modified">) {
  load().done[item.id] = { ...done, modified: item.modified };
}

export function markRefused(item: RollItem, reason: string) {
  load().refused[item.id] = { reason, modified: item.modified };
}

/** The next pass reads the item again. */
export function forgetDone(item: RollItem) {
  delete load().done[item.id];
}

export function saveLedger() {
  if (ledger) writeJson(FILE, ledger);
}
