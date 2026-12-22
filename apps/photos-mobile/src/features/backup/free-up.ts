import { deleteAssetsAsync } from "expo-media-library/legacy";
import { readAccount } from "~/features/account/session";
import { knownHashes } from "~/features/backup/api";
import { allAssets, backedUpHashes } from "~/features/backup/engine";

/** The phone's photos and videos that this phone backed up, with the hashes it sent. */
export async function findFreeable() {
  const assets = await allAssets();
  const hashes = backedUpHashes(assets.map((asset) => asset.id));
  return { ids: [...hashes.keys()], hashes };
}

/**
 * Deletes the phone's copies of backed-up items. It asks the server first and keeps every item
 * whose file is not in the library, or only in its trash. iOS asks the person to confirm and keeps
 * the items in Recently Deleted for 30 days. Resolves to the number deleted.
 */
export async function freeUpSpace() {
  const account = await readAccount();
  if (!account) return 0;
  const { ids, hashes } = await findFreeable();
  if (!ids.length) return 0;
  const known = await knownHashes(account, [...hashes.values()].flat(), true);
  const safe = ids.filter((id) =>
    (hashes.get(id) ?? []).every((hash) => known.has(hash)),
  );
  if (!safe.length) return 0;
  return (await deleteAssetsAsync(safe)) ? safe.length : 0;
}
