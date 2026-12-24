import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { isSealed, openSealed, openSym, sealSym, sealTo } from "./box";
import type { Keypair, Recipient } from "./types";
import { fromUtf8, utf8 } from "./encoding";
import type { Passkey } from "./passkeys";

export const contexts = {
  vaultKey: (vaultId: string, keyVersion: number) =>
    `vault-key:${vaultId}:${keyVersion}`,
  vaultInbox: (vaultId: string, keyVersion: number) =>
    `vault-inbox:${vaultId}:${keyVersion}`,
  vaultKeyHistory: (vaultId: string, oldVersion: number) =>
    `vault-key-history:${vaultId}:${oldVersion}`,
  vaultName: (vaultId: string) => `vault-name:${vaultId}`,
  item: (vaultId: string, itemId: string, version: number) =>
    `item:${vaultId}:${itemId}:${version}`,
  pair: (deviceId: string) => `pair:${deviceId}`,
  share: (shareId: string) => `share:${shareId}`,
};

export type ItemKind = "login" | "api_key" | "env" | "note";
export type FieldType = "text" | "secret" | "totp" | "url" | "email";

export interface ItemField {
  id: string;
  label: string;
  type: FieldType;
  value: string;
}

// Unknown keys stay in the object, so a rewrite by an older client keeps them.
export interface ItemData {
  kind: ItemKind;
  name: string;
  urls: string[];
  username: string;
  fields: ItemField[];
  notes: string;
  tags: string[];
  passkeys?: Passkey[];
  [extra: string]: unknown;
}

export interface ItemRef {
  vaultId: string;
  itemId: string;
  version: number;
}

const itemContext = (ref: ItemRef) =>
  contexts.item(ref.vaultId, ref.itemId, ref.version);

export const sealItem = (
  vaultKey: Uint8Array,
  ref: ItemRef,
  data: ItemData,
  nonce?: Uint8Array,
) => sealSym(vaultKey, JSON.stringify(data), itemContext(ref), nonce);

// Agents hold no vault key. They seal new items to the vault's inbox key.
export const sealItemToInbox = (
  inbox: Recipient,
  ref: ItemRef,
  data: ItemData,
) => sealTo(inbox, JSON.stringify(data), itemContext(ref));

export function openItem(
  keys: { vaultKey: Uint8Array; inbox: () => Keypair },
  ref: ItemRef,
  blob: string,
) {
  const json = isSealed(blob)
    ? openSealed(keys.inbox(), blob, itemContext(ref))
    : openSym(keys.vaultKey, blob, itemContext(ref));
  return JSON.parse(fromUtf8(json)) as ItemData;
}

export const sealVaultKeyFor = (
  member: Recipient,
  vaultId: string,
  keyVersion: number,
  vaultKey: Uint8Array,
) => sealTo(member, vaultKey, contexts.vaultKey(vaultId, keyVersion));

export const openVaultKey = (
  member: Keypair,
  vaultId: string,
  keyVersion: number,
  grant: string,
) => openSealed(member, grant, contexts.vaultKey(vaultId, keyVersion));

export const sealInboxPrivate = (
  vaultKey: Uint8Array,
  vaultId: string,
  keyVersion: number,
  inboxPrivate: Uint8Array,
) => sealSym(vaultKey, inboxPrivate, contexts.vaultInbox(vaultId, keyVersion));

export const openInboxPrivate = (
  vaultKey: Uint8Array,
  vaultId: string,
  keyVersion: number,
  sealed: string,
) => openSym(vaultKey, sealed, contexts.vaultInbox(vaultId, keyVersion));

// Everyone who holds the vault key can make it, so nothing extra is stored.
export const inboxKemSeed = (
  vaultKey: Uint8Array,
  vaultId: string,
  keyVersion: number,
) =>
  hkdf(
    sha256,
    vaultKey,
    utf8(contexts.vaultInbox(vaultId, keyVersion)),
    utf8("soroi-secrets/v2/inbox-kem"),
    64,
  );

export const sealOldVaultKey = (
  newKey: Uint8Array,
  vaultId: string,
  oldVersion: number,
  oldKey: Uint8Array,
) => sealSym(newKey, oldKey, contexts.vaultKeyHistory(vaultId, oldVersion));

export const openOldVaultKey = (
  newKey: Uint8Array,
  vaultId: string,
  oldVersion: number,
  sealed: string,
) => openSym(newKey, sealed, contexts.vaultKeyHistory(vaultId, oldVersion));

export const sealVaultName = (
  vaultKey: Uint8Array,
  vaultId: string,
  name: string,
) => sealSym(vaultKey, name, contexts.vaultName(vaultId));

export const openVaultName = (
  vaultKey: Uint8Array,
  vaultId: string,
  sealed: string,
) => fromUtf8(openSym(vaultKey, sealed, contexts.vaultName(vaultId)));
