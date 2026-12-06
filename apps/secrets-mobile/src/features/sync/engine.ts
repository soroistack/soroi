import type { ItemData, Keypair } from "@soroi/secrets-crypto";
import type { PushItem, PushResult, ServerVault } from "~/features/api/e2e";
import type {
  ItemRow,
  LocalStore,
  OutboxRow,
  VaultRow,
} from "~/features/store/types";
import type { VaultKeys } from "~/features/vault/keys";
import { isSealed, openItem, sealItem } from "@soroi/secrets-crypto";
import { normalizeItem, valueChanged } from "~/features/items/item";
import { mergeItems } from "~/features/items/merge";
import { inboxKeypair, openVaultKeys } from "~/features/vault/keys";

export type SyncApi = {
  pull(cursors: Record<string, number>): Promise<{ vaults: ServerVault[] }>;
  push(
    items: PushItem[],
    relayRequestId?: string,
  ): Promise<{ results: PushResult[] }>;
};

/** A write for an agent's relay request: only this item is pushed, and the server records the agent as its source. */
export type RelayWrite = { itemId: string; requestId: string };

export type KeyRing = Map<string, VaultKeys>;

export const TRASH_DAYS = 30;

export function keyRing(vaults: VaultRow[], me: Keypair): KeyRing {
  return new Map(
    vaults
      .filter((vault) => vault.keyVersion !== null)
      .map((vault) => [vault.id, openVaultKeys(vault.id, vault.keys, me)]),
  );
}

/** Opens one blob with the right vault key, or the inbox key for an agent's `s1.` blob. */
export function openBlob(
  ring: KeyRing,
  vaultId: string,
  itemId: string,
  version: number,
  keyVersion: number,
  blob: string,
): ItemData {
  const vault = ring.get(vaultId);
  const key = vault?.keys.get(keyVersion);
  if (!vault || !key) throw new Error("No key for this item.");
  return normalizeItem(
    openItem(
      { vaultKey: key, inbox: () => inboxKeypair(vault, keyVersion) },
      { vaultId, itemId, version },
      blob,
    ),
  );
}

function currentKey(ring: KeyRing, vault: VaultRow) {
  const key = vault.keyVersion
    ? ring.get(vault.id)?.keys.get(vault.keyVersion)
    : undefined;
  if (!key || vault.keyVersion === null)
    throw new Error("You do not hold this vault's key yet.");
  return { key, keyVersion: vault.keyVersion };
}

/**
 * Puts an edit in the outbox, sealed with the vault's current key for the next version.
 * A second edit before the first one reached the server keeps the first one's base.
 */
export async function queueEdit(
  store: LocalStore,
  ring: KeyRing,
  input: { vaultId: string; itemId: string; data: ItemData; deleted: boolean },
) {
  const vault = (await store.vaults()).find((row) => row.id === input.vaultId);
  if (!vault) throw new Error("This vault is gone.");
  if (!vault.canEdit)
    throw new Error("You can read this vault, but not change it.");
  const { key, keyVersion } = currentKey(ring, vault);
  const pending = (await store.outbox()).find((row) => row.id === input.itemId);
  const server = (await store.items()).find((row) => row.id === input.itemId);
  const base = pending
    ? {
        version: pending.baseVersion,
        blob: pending.baseBlob,
        keyVersion: pending.baseKeyVersion,
        deleted: pending.baseDeleted,
      }
    : {
        version: server?.version ?? 0,
        blob: server?.blob ?? null,
        keyVersion: server?.keyVersion ?? null,
        deleted: Boolean(server?.deletedAt),
      };
  const baseData =
    base.blob && base.keyVersion
      ? tryOpen(
          ring,
          input.vaultId,
          input.itemId,
          base.version,
          base.keyVersion,
          base.blob,
        )
      : null;
  const row: OutboxRow = {
    id: input.itemId,
    vaultId: input.vaultId,
    baseVersion: base.version,
    keyVersion,
    blob: sealItem(
      key,
      {
        vaultId: input.vaultId,
        itemId: input.itemId,
        version: base.version + 1,
      },
      input.data,
    ),
    valueChanged: valueChanged(baseData, input.data),
    deleted: input.deleted,
    editedAt: new Date().toISOString(),
    baseBlob: base.blob,
    baseKeyVersion: base.keyVersion,
    baseDeleted: base.deleted,
    error: null,
  };
  await store.saveOutbox(row);
  return row;
}

function tryOpen(
  ring: KeyRing,
  vaultId: string,
  itemId: string,
  version: number,
  keyVersion: number,
  blob: string,
) {
  try {
    return openBlob(ring, vaultId, itemId, version, keyVersion, blob);
  } catch {
    return null;
  }
}

async function pull(store: LocalStore, api: SyncApi) {
  const local = await store.vaults();
  const cursors = Object.fromEntries(
    local.map((vault) => [vault.id, vault.cursor]),
  );
  const { vaults } = await api.pull(cursors);
  const seen = new Set<string>();
  for (const { items, ...vault } of vaults) {
    seen.add(vault.id);
    await store.saveVault({
      id: vault.id,
      kind: vault.kind,
      name: vault.name,
      canEdit: vault.canEdit,
      keyVersion: vault.keyVersion,
      rotateDue: vault.rotateDue,
      keys: vault.keys,
      cursor: vault.cursor,
    });
    await store.saveItems(
      items.map((item) => ({ ...item, vaultId: vault.id })),
    );
  }
  // Access ended: the vault and its items leave the phone.
  for (const vault of local)
    if (!seen.has(vault.id)) await store.removeVault(vault.id);
  // The server purges the trash after 30 days without telling, so the phone drops it too.
  const purgeBefore = Date.now() - TRASH_DAYS * 86_400_000;
  await store.removeItems(
    (await store.items())
      .filter(
        (item) => item.deletedAt && Date.parse(item.deletedAt) < purgeBefore,
      )
      .map((item) => item.id),
  );
}

/** Agent items arrive sealed to the inbox key. The first device with the vault key seals them again (SPEC.md). */
async function resealAgentItems(store: LocalStore, ring: KeyRing) {
  const vaults = new Map(
    (await store.vaults()).map((vault) => [vault.id, vault]),
  );
  const pending = new Set((await store.outbox()).map((row) => row.id));
  for (const item of await store.items()) {
    const vault = vaults.get(item.vaultId);
    if (
      !isSealed(item.blob) ||
      pending.has(item.id) ||
      !vault?.canEdit ||
      vault.rotateDue
    )
      continue;
    const data = tryOpen(
      ring,
      item.vaultId,
      item.id,
      item.version,
      item.keyVersion,
      item.blob,
    );
    if (!data) continue;
    const row = await queueEdit(store, ring, {
      vaultId: item.vaultId,
      itemId: item.id,
      data,
      deleted: Boolean(item.deletedAt),
    });
    // The value did not change. It only moved from the inbox key to the vault key.
    await store.saveOutbox({ ...row, valueChanged: false });
  }
}

/** Rebuilds an outbox row on top of the server's newer version: three-way merge, then seal again. */
async function rebase(
  store: LocalStore,
  ring: KeyRing,
  row: OutboxRow,
  server: ItemRow | undefined,
  vault: VaultRow,
) {
  const local = openBlob(
    ring,
    row.vaultId,
    row.id,
    row.baseVersion + 1,
    row.keyVersion,
    row.blob,
  );
  if (!server || server.version === row.baseVersion) {
    // Same base, only the vault key changed: seal again with the new key.
    const { key, keyVersion } = currentKey(ring, vault);
    await store.saveOutbox({
      ...row,
      keyVersion,
      blob: sealItem(
        key,
        { vaultId: row.vaultId, itemId: row.id, version: row.baseVersion + 1 },
        local,
      ),
    });
    return;
  }
  const remote = openBlob(
    ring,
    row.vaultId,
    row.id,
    server.version,
    server.keyVersion,
    server.blob,
  );
  const base =
    row.baseBlob && row.baseKeyVersion
      ? tryOpen(
          ring,
          row.vaultId,
          row.id,
          row.baseVersion,
          row.baseKeyVersion,
          row.baseBlob,
        )
      : null;
  const merged = mergeItems(
    base,
    { data: local, updatedAt: row.editedAt },
    { data: remote, updatedAt: server.updatedAt },
  );
  const localWins = Date.parse(row.editedAt) > Date.parse(server.updatedAt);
  const remoteDeleted = Boolean(server.deletedAt);
  const deleted =
    row.deleted === row.baseDeleted
      ? remoteDeleted
      : remoteDeleted === row.baseDeleted
        ? row.deleted
        : localWins
          ? row.deleted
          : remoteDeleted;
  const { key, keyVersion } = currentKey(ring, vault);
  await store.saveOutbox({
    ...row,
    baseVersion: server.version,
    keyVersion,
    blob: sealItem(
      key,
      { vaultId: row.vaultId, itemId: row.id, version: server.version + 1 },
      merged,
    ),
    valueChanged: valueChanged(remote, merged),
    deleted,
    baseBlob: server.blob,
    baseKeyVersion: server.keyVersion,
    baseDeleted: remoteDeleted,
    error: null,
  });
}

async function push(
  store: LocalStore,
  api: SyncApi,
  ring: KeyRing,
  relay?: RelayWrite,
) {
  const vaults = new Map(
    (await store.vaults()).map((vault) => [vault.id, vault]),
  );
  const server = new Map((await store.items()).map((item) => [item.id, item]));
  for (const row of await store.outbox()) {
    const vault = vaults.get(row.vaultId);
    if (!vault) {
      await store.removeOutbox(row.id);
      continue;
    }
    const current = server.get(row.id);
    const moved = current && current.version !== row.baseVersion;
    const rekeyed =
      vault.keyVersion !== null && vault.keyVersion !== row.keyVersion;
    if (moved || rekeyed) {
      try {
        await rebase(store, ring, row, current, vault);
      } catch (error) {
        await store.saveOutbox({
          ...row,
          error: error instanceof Error ? error.message : "Could not merge.",
        });
      }
    }
  }

  const rows = (await store.outbox())
    .filter((row) => !row.error && (!relay || row.id === relay.itemId))
    .slice(0, 500);
  if (rows.length === 0) return { conflicts: 0 };
  const { results } = await api.push(
    rows.map((row) => ({
      id: row.id,
      vaultId: row.vaultId,
      baseVersion: row.baseVersion,
      keyVersion: row.keyVersion,
      blob: row.blob,
      valueChanged: row.valueChanged,
      deleted: row.deleted,
    })),
    relay?.requestId,
  );
  let conflicts = 0;
  const now = new Date().toISOString();
  for (const result of results) {
    const row = rows.find((candidate) => candidate.id === result.id);
    if (!row) continue;
    if (result.status === "accepted") {
      const before = server.get(row.id);
      await store.saveItems([
        {
          id: row.id,
          vaultId: row.vaultId,
          version: result.version,
          keyVersion: row.keyVersion,
          blob: row.blob,
          source: before?.source ?? "user",
          createdBy: before?.createdBy ?? "",
          createdAt: before?.createdAt ?? now,
          updatedBy: before?.updatedBy ?? "",
          updatedAt: now,
          deletedAt: row.deleted ? (before?.deletedAt ?? now) : null,
          valueChangedAt: row.valueChanged
            ? now
            : (before?.valueChangedAt ?? null),
        },
      ]);
      await store.removeOutbox(row.id);
    } else if (result.status === "conflict") {
      conflicts++;
    } else {
      await store.saveOutbox({ ...row, error: result.reason });
    }
  }
  return { conflicts };
}

/** Pull, seal agent items again, push. A conflict pulls the newer version and merges, up to three rounds. */
export async function syncVaults(
  store: LocalStore,
  api: SyncApi,
  me: Keypair,
  relay?: RelayWrite,
) {
  for (let round = 0; round < 3; round++) {
    await pull(store, api);
    const ring = keyRing(await store.vaults(), me);
    await resealAgentItems(store, ring);
    const { conflicts } = await push(store, api, ring, relay);
    if (conflicts === 0) return ring;
  }
  return keyRing(await store.vaults(), me);
}
