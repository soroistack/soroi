import type { AccountKeys, ItemData } from "@soroi/secrets-crypto";
import type { PulledItem, PulledVault } from "~/features/items/vault-types";
import type { OpenVault } from "~/features/keys/vault-keys";
import {
  fromB64url,
  newKey,
  newKeypair,
  openItem,
  sealInboxPrivate,
  sealItem,
  sealOldVaultKey,
  sealVaultKeyFor,
  toB64url,
  verifyKeyBundle,
} from "@soroi/secrets-crypto";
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
  JSON.stringify(
    (data?.fields ?? [])
      .filter((field) => field.type !== "text")
      .map((field) => [field.id, field.value]),
  );

// Writes one new version on top of the version this tab saw. A conflict means another
// device wrote first: the caller reloads and the person tries again.
export async function saveItem(input: {
  vault: PulledVault;
  open: OpenVault;
  itemId?: string;
  baseVersion: number;
  before: ItemData | null;
  data: ItemData;
  deleted?: boolean;
  // The agent request this write answers. The server stores the agent as its source.
  relayRequestId?: string;
}) {
  const itemId = input.itemId ?? crypto.randomUUID();
  const version = input.baseVersion + 1;
  const { results } = await trpcClient.e2e.sync.push.mutate({
    items: [
      {
        id: itemId,
        vaultId: input.vault.id,
        baseVersion: input.baseVersion,
        keyVersion: input.open.keyVersion,
        blob: sealItem(
          input.open.keys.get(input.open.keyVersion)!,
          { vaultId: input.vault.id, itemId, version },
          input.data,
        ),
        valueChanged: secretValues(input.before) !== secretValues(input.data),
        deleted: input.deleted ?? false,
      },
    ],
    relayRequestId: input.relayRequestId,
  });
  const result = results[0]!;
  if (result.status !== "accepted") throw new Error(result.reason);
  return itemId;
}

async function memberKeys(userIds: string[]) {
  const rows = await trpcClient.e2e.people.keys.query({ userIds });
  // A key the server cannot prove the person signed is never used to share a vault key.
  return rows.filter((row) =>
    verifyKeyBundle(
      {
        encPublic: fromB64url(row.encPublic),
        sigPublic: fromB64url(row.sigPublic),
        signature: row.keyBundleSig,
      },
      row.userId,
    ),
  );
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
        fromB64url(member.encPublic),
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
    previousKey: sealOldVaultKey(
      newVaultKey,
      vault.id,
      open.keyVersion,
      open.keys.get(open.keyVersion)!,
    ),
    grants: [
      {
        userId: input.accountId,
        sealed: sealVaultKeyFor(
          input.account.encPublic,
          vault.id,
          keyVersion,
          newVaultKey,
        ),
      },
      ...others.map((member) => ({
        userId: member.userId,
        sealed: sealVaultKeyFor(
          fromB64url(member.encPublic),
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

// Field ids of server-sealed secrets, mapped to item fields.
const LEGACY_FIELDS: Record<string, { id: string; label: string }> = {
  password: { id: "password", label: "Password" },
  value: { id: "key", label: "Key" },
  content: { id: "env", label: "Contents" },
  text: { id: "text", label: "Text" },
};

// Moves a server-sealed project to end-to-end: the server opens each secret once, this browser
// seals them with a new vault key for every member who has keys, and the server drops its copy.
export async function migrateVault(input: {
  vaultId: string;
  account: AccountKeys;
  accountId: string;
  memberIds: string[];
}) {
  const secrets = await trpcClient.e2e.vaults.migrationSource.mutate({
    vaultId: input.vaultId,
  });
  const vaultKey = newKey();
  const inbox = newKeypair();
  const others = await memberKeys(
    input.memberIds.filter((id) => id !== input.accountId),
  );
  const seal = (encPublic: Uint8Array) =>
    sealVaultKeyFor(encPublic, input.vaultId, 1, vaultKey);
  await trpcClient.e2e.vaults.migrate.mutate({
    vaultId: input.vaultId,
    inboxPublic: toB64url(inbox.publicKey),
    inboxPrivate: sealInboxPrivate(
      vaultKey,
      input.vaultId,
      1,
      inbox.privateKey,
    ),
    grants: [
      { userId: input.accountId, sealed: seal(input.account.encPublic) },
      ...others.map((member) => ({
        userId: member.userId,
        sealed: seal(fromB64url(member.encPublic)),
      })),
    ],
    items: secrets.map((row) => {
      const data: ItemData = {
        kind: row.kind,
        name: row.name,
        urls: row.url ? [row.url] : [],
        username: row.username ?? "",
        fields: Object.entries(row.fields)
          .filter(([key]) => key !== "notes")
          .map(([key, value]) => ({
            ...(LEGACY_FIELDS[key] ?? { id: key, label: key }),
            type: "secret" as const,
            value,
          })),
        notes: row.fields.notes ?? "",
        tags: [],
      };
      return {
        id: row.id,
        blob: sealItem(
          vaultKey,
          { vaultId: input.vaultId, itemId: row.id, version: 1 },
          data,
        ),
      };
    }),
  });
}
