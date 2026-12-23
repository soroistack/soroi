import type { Account } from "~/features/account/account";
import type { RollItem, RollPart } from "~/features/backup/camera-roll.shared";
import type { Phase } from "~/features/backup/plan";
import { useSyncExternalStore } from "react";
import {
  onAccountChange,
  readAccount,
  signOut,
} from "~/features/account/session";
import { refreshTimeline } from "~/features/api/queries";
import { knownHashes, TokenRefused, uploadPart } from "~/features/backup/api";
import {
  hashOf,
  listRoll,
  partsOf,
  releaseParts,
  rollAccess,
} from "~/features/backup/camera-roll";
import {
  claimLedger,
  doneFor,
  markDone,
  markRefused,
  refusalOf,
  saveLedger,
} from "~/features/backup/ledger";
import { connection } from "~/features/backup/network";
import {
  chunks,
  MAX_BYTES,
  networkAllows,
  retryDelay,
} from "~/features/backup/plan";
import { loadSettings, resetSettings } from "~/features/backup/settings";

// One backup pass: list the phone's photos and videos, newest first, skip what the ledger has,
// hash the rest, ask the server which hashes it has, and upload the others one by one. An item is
// done only when the server has confirmed the hash of each of its files. A pass never changes or
// deletes anything on the phone or in the library.

export type BackupStatus = {
  phase: Phase;
  /** Photos and videos on the phone. */
  total: number;
  /** Not backed up yet, newest first. */
  waiting: RollItem[];
  /** Files the server will never take, with its reason. */
  refused: { item: RollItem; reason: string }[];
  current: { id: string; sent: number; size: number } | null;
  /** Why the last upload failed. */
  message: string | null;
  /** The person gave access to some photos only. */
  limited: boolean;
};

const START: BackupStatus = {
  phase: "scanning",
  total: 0,
  waiting: [],
  refused: [],
  current: null,
  message: null,
  limited: false,
};

let status = START;
const listeners = new Set<() => void>();

function publish(patch: Partial<BackupStatus>) {
  status = { ...status, ...patch };
  for (const listener of listeners) listener();
}

export function backupStatus() {
  return status;
}

export function useBackupStatus() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, backupStatus);
}

const BATCH = 20;
// After this many failures in a row the server is down, not one file broken.
const MAX_FAILURES = 3;

// Items that failed wait longer each time, so one broken file does not hold up the others.
const failures = new Map<string, { tries: number; retryAt: number }>();

/** The connection came back, or the person asked: failed items need not wait. */
export function retryNow() {
  for (const failure of failures.values()) failure.retryAt = 0;
}

/** When the first failed item may try again, or null. */
export function nextRetry() {
  const times = [...failures.values()].map((failure) => failure.retryAt);
  return times.length ? Math.min(...times) : null;
}

type Options = {
  /** The pass starts no new upload after this time. */
  until: number;
  /** iOS ends the background time. */
  signal?: AbortSignal;
  /** "Back up now" runs even when automatic backup is off. */
  manual: boolean;
};

type Pass = Options & {
  account: Account;
  signal: AbortSignal;
  /** Failures in a row. */
  failed: number;
  /** Something new reached the library since the timeline was last read. */
  uploaded: boolean;
};

/** Ends the pass. The phase says why. */
class Stop extends Error {}

function leaveQueue(item: RollItem) {
  failures.delete(item.id);
  publish({
    waiting: status.waiting.filter((other) => other.id !== item.id),
    current: null,
  });
}

function refuse(item: RollItem, reason: string) {
  markRefused(item, reason);
  publish({ refused: [...status.refused, { item, reason }] });
  leaveQueue(item);
}

async function checkNetwork() {
  const now = await connection();
  if (networkAllows(now, loadSettings().wifiOnly)) return;
  publish({
    phase: now === "none" ? "offline" : "waiting-wifi",
    current: null,
  });
  throw new Stop();
}

function checkTime(pass: Pass) {
  if (pass.signal.aborted || Date.now() > pass.until) throw new Stop();
}

// The item stays in the queue. The pass goes on with the next one, unless the connection is gone
// or the server fails again and again.
async function fail(pass: Pass, item: RollItem, error: unknown) {
  if (pass.signal.aborted) throw new Stop();
  const tries = (failures.get(item.id)?.tries ?? 0) + 1;
  failures.set(item.id, { tries, retryAt: Date.now() + retryDelay(tries) });
  publish({
    current: null,
    message: error instanceof Error ? error.message : "The upload failed.",
  });
  await checkNetwork();
  pass.failed += 1;
  if (pass.failed >= MAX_FAILURES) throw new Stop();
}

type Read = { item: RollItem; parts: (RollPart & { hash: string })[] };

async function readItem(item: RollItem): Promise<Read> {
  const files = await partsOf(item);
  const parts: Read["parts"] = [];
  for (const part of files) {
    // A file over the limit goes to the refused list, so nobody waits for its hash.
    const hash = part.size > MAX_BYTES ? "" : await hashOf(part);
    parts.push({ ...part, hash });
  }
  return { item, parts };
}

async function sendItem(pass: Pass, { item, parts }: Read, known: Set<string>) {
  for (const part of parts) {
    if (known.has(part.hash)) continue;
    checkTime(pass);
    await checkNetwork();
    const show = (sent: number) =>
      publish({ current: { id: item.id, sent, size: part.size } });
    show(0);
    const outcome = await uploadPart(
      pass.account,
      item,
      part,
      part.hash,
      show,
      pass.signal,
    );
    if (outcome.kind === "signed-out") throw new TokenRefused("Sign in again.");
    if (outcome.kind === "refused") return refuse(item, outcome.message);
    if (outcome.kind === "failed") throw new Error(outcome.message);
    known.add(part.hash);
    pass.uploaded = true;
  }
  markDone(item, {
    hashes: parts.map((part) => part.hash),
    bytes: parts.reduce((sum, part) => sum + part.size, 0),
    exported: parts.some((part) => part.exported),
  });
  leaveQueue(item);
  pass.failed = 0;
}

async function backUpBatch(pass: Pass, batch: RollItem[]) {
  const reads: Read[] = [];
  try {
    for (const item of batch) {
      checkTime(pass);
      try {
        const read = await readItem(item);
        reads.push(read);
      } catch (error) {
        await fail(pass, item, error);
      }
    }
    const small = reads.filter(({ item, parts }) => {
      const big = parts.find((part) => part.size > MAX_BYTES);
      if (big) refuse(item, `${big.name} is bigger than 8 GB.`);
      return !big;
    });
    const known = await knownHashes(
      pass.account,
      small.flatMap(({ parts }) => parts.map((part) => part.hash)),
      pass.signal,
    );
    for (const read of small) {
      try {
        await sendItem(pass, read, known);
      } catch (error) {
        if (error instanceof Stop || error instanceof TokenRefused) throw error;
        await fail(pass, read.item, error);
      }
    }
  } finally {
    for (const { parts } of reads) releaseParts(parts);
    saveLedger();
    if (pass.uploaded) refreshTimeline();
    pass.uploaded = false;
  }
}

async function runPass(options: Options, signal: AbortSignal) {
  const account = await readAccount();
  if (!account) return;
  claimLedger(account.email);
  const access = await rollAccess();
  if (access === "none") {
    publish({ ...START, phase: "no-permission" });
    return;
  }
  publish({ phase: "scanning", message: null, limited: access === "limited" });
  const items = await listRoll();
  const refused: BackupStatus["refused"] = [];
  const waiting: RollItem[] = [];
  for (const item of items) {
    const reason = refusalOf(item);
    if (reason) refused.push({ item, reason });
    else if (!doneFor(item)) waiting.push(item);
  }
  const onPhone = new Set(items.map((item) => item.id));
  for (const id of failures.keys()) if (!onPhone.has(id)) failures.delete(id);
  publish({ total: items.length, waiting, refused });

  if (!loadSettings().auto && !options.manual) {
    publish({ phase: "off" });
    return;
  }
  const pass: Pass = {
    ...options,
    account,
    signal,
    failed: 0,
    uploaded: false,
  };
  const due = waiting.filter(
    (item) => (failures.get(item.id)?.retryAt ?? 0) <= Date.now(),
  );
  for (const batch of chunks(due, BATCH)) {
    checkTime(pass);
    await checkNetwork();
    publish({ phase: "uploading" });
    await backUpBatch(pass, batch);
  }
}

let running: Promise<void> | null = null;
let controller = new AbortController();

async function run(options: Options) {
  controller = new AbortController();
  const { signal } = controller;
  const end = () => controller.abort();
  if (options.signal?.aborted) end();
  options.signal?.addEventListener("abort", end, { once: true });
  let refusedToken = false;
  try {
    await runPass(options, signal);
  } catch (error) {
    if (error instanceof TokenRefused) refusedToken = true;
    else if (!(error instanceof Stop) && !signal.aborted) {
      publish({
        phase: "error",
        message: error instanceof Error ? error.message : "The backup stopped.",
      });
      if ((await connection().catch(() => null)) === "none")
        publish({ phase: "offline" });
    }
  } finally {
    options.signal?.removeEventListener("abort", end);
    running = null;
  }
  publish({ current: null });
  if (status.phase === "uploading" || status.phase === "scanning")
    publish({ phase: failures.size ? "error" : "idle" });
  if (refusedToken) await signOut(true);
}

/** Runs one pass, or joins the one that already runs. */
export function runBackup(options: Options) {
  running ??= run(options);
  return running;
}

/** Before a person signs in or out: ends their backup and forgets what the screens showed. */
onAccountChange(async (account) => {
  await stopBackup();
  failures.clear();
  publish(START);
  if (account && claimLedger(account.email)) resetSettings();
});

/** Stops the upload on the way and waits for the pass to end. The next pass sends the file again. */
export async function stopBackup() {
  controller.abort();
  await running;
}
