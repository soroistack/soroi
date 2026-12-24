import type { AccountKeys, Keypair } from "@soroi/secrets-crypto";
import type { PulledVault } from "~/features/items/vault-types";
import {
  accountKeypair,
  fromB64url,
  inboxKemSeed,
  newKeypair,
  openInboxPrivate,
  openOldVaultKey,
  openVaultKey,
} from "@soroi/secrets-crypto";

export interface OpenVault {
  keyVersion: number;
  // Every key version this person can reach. Old versions open old item history.
  keys: Map<number, Uint8Array>;
  inbox: (keyVersion: number) => Keypair;
}

// Opens the newest vault key sealed for this person, then walks the chain of older keys.
// Null: no key for this person yet. A member who holds it seals one on their next sync.
export function openVault(
  vault: PulledVault,
  account: AccountKeys,
): OpenVault | null {
  const me = accountKeypair(account);
  const newest = vault.keys
    .filter((key) => key.myGrant)
    .sort((a, b) => b.keyVersion - a.keyVersion)[0];
  if (!newest?.myGrant) return null;
  const keys = new Map<number, Uint8Array>();
  keys.set(
    newest.keyVersion,
    openVaultKey(me, vault.id, newest.keyVersion, newest.myGrant),
  );
  for (let version = newest.keyVersion; version > 1; version--) {
    const row = vault.keys.find((key) => key.keyVersion === version);
    if (!row?.previousKey) break;
    keys.set(
      version - 1,
      openOldVaultKey(
        keys.get(version)!,
        vault.id,
        version - 1,
        row.previousKey,
      ),
    );
  }
  const inboxes = new Map<number, Keypair>();
  return {
    keyVersion: newest.keyVersion,
    keys,
    inbox: (keyVersion) => {
      const cached = inboxes.get(keyVersion);
      if (cached) return cached;
      const row = vault.keys.find((key) => key.keyVersion === keyVersion);
      const key = keys.get(keyVersion);
      if (!row || !key) throw new Error("No key for this item.");
      const pair: Keypair = {
        ...newKeypair(
          openInboxPrivate(key, vault.id, keyVersion, row.inboxPrivate),
        ),
        kemSeed: inboxKemSeed(key, vault.id, keyVersion),
      };
      if (fromB64url(row.inboxPublic).join() !== pair.publicKey.join()) {
        throw new Error("The vault inbox key does not match.");
      }
      inboxes.set(keyVersion, pair);
      return pair;
    },
  };
}
