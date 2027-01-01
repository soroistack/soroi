import type { AccountKeys, ItemData } from "@soroi/secrets-crypto";
import type { PulledItem, PulledVault } from "~/features/items/vault-types";
import type { OpenVault } from "~/features/keys/vault-keys";
import {
  inboxKemSeed,
  kemPublicOf,
  newKey,
  passkeysOf,
  newKeypair,
  openItem,
  sealInboxPrivate,
  sealItem,
  sealOldVaultKey,
  sealVaultKeyFor,
  toB64url,
  verifiedRecipient,
} from "@soroi/secrets-crypto";
import { myRecipient } from "~/features/keys/account-client";
import { trpcClient } from "~/platform/trpc-client";

export interface DecryptedItem {
  row: PulledItem;
  data: ItemData | null;
}

export function decryptItems(vault: PulledVault, open: OpenVault) {
  return vault.items.map((row): DecryptedItem => {
    const key = open.keys.get(row.keyVersion);
    if (!key) return { row, data: null };
    try {
      const data = openItem(
        { vaultKey: key, inbox: () => open.inbox(row.keyVersion) },
        { vaultId: vault.id, itemId: row.id, version: row.version },
        row.blob,
      );
      return { row, data };
    } catch {
      return { row, data: null };
    }
  });
}

const secretValues = (data: ItemData | null) =>
  JSON.stringify([
    (data?.fields ?? [])
      .filter((field) => field.type !== "text")
      .map((field) => [field.id, field.value]),
    (data ? passkeysOf(data) : []).map((key) => [
      key.credentialId,
      key.privateKey,
    ]),
  ]);

export interface ItemChange {
  itemId?: string;
  // 0 for a new item.
  baseVersion: number;
  before: ItemData | null;
  data: ItemData;
  deleted?: boolean;
}

// Seals each change in the browser and writes it on top of the version this tab saw. The results
// come in the order of the changes. A conflict means another device wrote first.
export async function saveItems(input: {
  vault: PulledVault;
  open: OpenVault;
  changes: ItemChange[];
  // The agent request this write answers. The server stores the agent as its source.
  relayRequestId?: string;
}) {
  const { vault, open } = input;
  const { results } = await trpcClient.e2e.sync.push.mutate({
    items: input.changes.map((change) => {
      const itemId = change.itemId ?? crypto.randomUUID();
      return {
        id: itemId,
        vaultId: vault.id,
        baseVersion: change.baseVersion,
        keyVersion: open.keyVersion,
        blob: sealItem(
          open.keys.get(open.keyVersion)!,
          { vaultId: vault.id, itemId, version: change.baseVersion + 1 },
          change.data,
        ),
        valueChanged: secretValues(change.before) !== secretValues(change.data),
        deleted: change.deleted ?? false,
      };
    }),
    relayRequestId: input.relayRequestId,
  });
  return results;
}

// Writes one item. The caller reloads after a conflict and the person tries again.
export async function saveItem({
  vault,
  open,
  relayRequestId,
  ...change
}: ItemChange & {
  vault: PulledVault;
  open: OpenVault;
  relayRequestId?: string;
}) {
  const [result] = await saveItems({
    vault,
    open,
    changes: [change],
    relayRequestId,
  });
  if (result!.status !== "accepted") throw new Error(result!.reason);
  return result!.id;
}

async function memberKeys(userIds: string[]) {
  const rows = await trpcClient.e2e.people.keys.query({ userIds });
  // A key the server cannot prove the person signed is never used to share a vault key.
  return rows.flatMap((row) => {
    const recipient = verifiedRecipient(row, row.userId);
    return recipient ? [{ userId: row.userId, recipient }] : [];
  });
}

// Seals the current vault key for members who got access but have no copy yet.
export async function grantPendingMembers(vault: PulledVault, open: OpenVault) {
  const verified = await memberKeys(
    vault.pendingMembers.map((member) => member.userId),
  );
  if (verified.length === 0) return 0;
  const { granted } = await trpcClient.e2e.vaults.grantKeys.mutate({
    vaultId: vault.id,
    keyVersion: open.keyVersion,
    grants: verified.map((member) => ({
      userId: member.userId,
      sealed: sealVaultKeyFor(
        member.recipient,
        vault.id,
        open.keyVersion,
        open.keys.get(open.keyVersion)!,
      ),
    })),
  });
  return granted;
}

// After a revoke: a new key for the people who still have access, and every item sealed with it.
export async function rotateVault(input: {
  vault: PulledVault;
  open: OpenVault;
  account: AccountKeys;
  accountId: string;
  memberIds: string[];
}) {
  const { vault, open } = input;
  const keyVersion = open.keyVersion + 1;
  const newVaultKey = newKey();
  const inbox = newKeypair();
  const me = await myRecipient(input.account);
  const others = await memberKeys(
    input.memberIds.filter((id) => id !== input.accountId),
  );
  const items = decryptItems(vault, open);
  if (items.some((item) => item.data === null)) {
    throw new Error("Some items do not open. Sync again before a key change.");
  }
  await trpcClient.e2e.vaults.rotate.mutate({
    vaultId: vault.id,
    keyVersion,
    inboxPublic: toB64url(inbox.publicKey),
    inboxPrivate: sealInboxPrivate(
      newVaultKey,
      vault.id,
      keyVersion,
      inbox.privateKey,
    ),
    inboxKemPublic: me.kemPublic
      ? toB64url(kemPublicOf(inboxKemSeed(newVaultKey, vault.id, keyVersion)))
      : undefined,
    previousKey: sealOldVaultKey(
      newVaultKey,
      vault.id,
      open.keyVersion,
      open.keys.get(open.keyVersion)!,
    ),
    grants: [
      {
        userId: input.accountId,
        sealed: sealVaultKeyFor(me, vault.id, keyVersion, newVaultKey),
      },
      ...others.map((member) => ({
        userId: member.userId,
        sealed: sealVaultKeyFor(
          member.recipient,
          vault.id,
          keyVersion,
          newVaultKey,
        ),
      })),
    ],
    items: items.map(({ row, data }) => ({
      id: row.id,
      baseVersion: row.version,
      blob: sealItem(
        newVaultKey,
        { vaultId: vault.id, itemId: row.id, version: row.version + 1 },
        data!,
      ),
    })),
  });
}
