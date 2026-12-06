import type { Keypair } from "@soroi/secrets-crypto";
import type { ServerKey } from "~/features/api/e2e";
import {
  newKeypair,
  openInboxPrivate,
  openOldVaultKey,
  openVaultKey,
} from "@soroi/secrets-crypto";

export type VaultKeys = {
  vaultId: string;
  /** Every key version this person can open. */
  keys: Map<number, Uint8Array>;
  inboxes: Map<number, string>;
};

/**
 * Opens the vault keys: each version sealed to me directly, and every older one through the
 * `previousKey` chain (SPEC.md "Vault keys": old keys stay readable).
 */
export function openVaultKeys(
  vaultId: string,
  serverKeys: ServerKey[],
  me: Keypair,
): VaultKeys {
  const keys = new Map<number, Uint8Array>();
  const inboxes = new Map<number, string>();
  const sorted = [...serverKeys].sort((a, b) => b.keyVersion - a.keyVersion);
  for (const row of sorted) {
    inboxes.set(row.keyVersion, row.inboxPrivate);
    if (row.myGrant) {
      try {
        keys.set(
          row.keyVersion,
          openVaultKey(me, vaultId, row.keyVersion, row.myGrant),
        );
      } catch {
        // A grant that does not open (wrong recipient, broken box) is skipped. The chain may still open it.
      }
    }
  }
  for (const row of sorted) {
    const key = keys.get(row.keyVersion);
    const older = row.keyVersion - 1;
    if (!key || !row.previousKey || older < 1 || keys.has(older)) continue;
    try {
      keys.set(older, openOldVaultKey(key, vaultId, older, row.previousKey));
    } catch {
      // Keep going: an older key may still come from its own grant.
    }
  }
  return { vaultId, keys, inboxes };
}

/** The inbox keypair of a key version, for items an agent sealed (`s1.` blobs). */
export function inboxKeypair(vault: VaultKeys, keyVersion: number): Keypair {
  const key = vault.keys.get(keyVersion);
  const sealed = vault.inboxes.get(keyVersion);
  if (!key || !sealed) throw new Error("No inbox key for this version.");
  return newKeypair(openInboxPrivate(key, vault.vaultId, keyVersion, sealed));
}
