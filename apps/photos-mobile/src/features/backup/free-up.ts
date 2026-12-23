import type { RollItem } from "~/features/backup/camera-roll.shared";
import { readAccount, signOut } from "~/features/account/session";
import { storedHashes, TokenRefused } from "~/features/backup/api";
import {
  canFreeUp,
  deleteFromPhone,
  hashOf,
  listRoll,
  partsOf,
  releaseParts,
} from "~/features/backup/camera-roll";
import { doneFor, forgetDone, saveLedger } from "~/features/backup/ledger";

// "Free up space". Three things must agree before an item is given to the phone's delete question:
// the ledger says this phone backed it up, the file on the phone still has those hashes, and the
// server has just confirmed each hash.

/** Android refuses a delete question about thousands of items at once. */
const MOST = 500;

export type Freeable = { item: RollItem; bytes: number };

async function confirmed(hashes: string[]) {
  const account = await readAccount();
  if (!account) return new Set<string>();
  try {
    return await storedHashes(account, hashes);
  } catch (error) {
    if (error instanceof TokenRefused) await signOut(true);
    throw error;
  }
}

/** The items to offer, oldest first. */
export async function findFreeable(): Promise<Freeable[]> {
  if (!canFreeUp) return [];
  const backedUp = (await listRoll()).flatMap((item) => {
    const done = doneFor(item);
    return done && !done.exported ? [{ item, done }] : [];
  });
  const safe = await confirmed(backedUp.flatMap(({ done }) => done.hashes));
  return backedUp
    .filter(({ done }) => done.hashes.every((hash) => safe.has(hash)))
    .map(({ item, done }) => ({ item, bytes: done.bytes }))
    .reverse()
    .slice(0, MOST);
}

async function unchanged(item: RollItem) {
  const done = doneFor(item);
  if (!done) return false;
  const parts = await partsOf(item);
  try {
    const hashes: string[] = [];
    for (const part of parts) hashes.push(await hashOf(part));
    if (hashes.join() === done.hashes.join()) return true;
    // Different bytes under the same modified time. The next pass backs them up.
    forgetDone(item);
    saveLedger();
    return false;
  } finally {
    releaseParts(parts);
  }
}

/**
 * Checks each item again and lets the phone ask the person. Resolves to the items that are gone
 * from the phone, also when the person says no.
 */
export async function freeUp(
  items: RollItem[],
  onChecked: (count: number) => void,
) {
  if (!canFreeUp) return [];
  const same: RollItem[] = [];
  for (const [index, item] of items.entries()) {
    if (await unchanged(item).catch(() => false)) same.push(item);
    onChecked(index + 1);
  }
  const safe = await confirmed(
    same.flatMap((item) => doneFor(item)?.hashes ?? []),
  );
  const now = new Map(
    (await listRoll()).map((item) => [item.id, item.modified]),
  );
  const ready = same.filter(
    (item) =>
      now.get(item.id) === item.modified &&
      doneFor(item)?.hashes.every((hash) => safe.has(hash)),
  );
  if (!ready.length) return [];
  // "No" in the phone's question is an error here. The list below says what is really gone.
  await deleteFromPhone(ready.map((item) => item.id)).catch(() => undefined);
  const left = new Set((await listRoll()).map((item) => item.id));
  return ready.filter((item) => !left.has(item.id));
}
