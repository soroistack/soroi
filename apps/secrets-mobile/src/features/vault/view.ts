import type { ItemData } from "@soroi/secrets-crypto";
import type { ItemRow, OutboxRow, VaultRow } from "~/features/store/types";
import type { KeyRing } from "~/features/sync/engine";
import { matchesQuery } from "~/features/items/item";
import { openBlob } from "~/features/sync/engine";

export type ViewVault = {
  id: string;
  name: string;
  kind: "personal" | "team";
  canEdit: boolean;
  /** No key on this phone yet: the vault still waits for its move to end-to-end, or for a member to grant the key. */
  waiting: boolean;
};

export type ViewItem = {
  id: string;
  vaultId: string;
  data: ItemData;
  version: number;
  updatedAt: string;
  deletedAt: string | null;
  source: string;
  /** An edit on this phone that the server has not accepted yet. */
  pending: boolean;
  error: string | null;
};

export function buildVaults(rows: VaultRow[], ring: KeyRing): ViewVault[] {
  return rows
    .map((row) => {
      const keys = ring.get(row.id);
      return {
        id: row.id,
        name: row.kind === "personal" ? "Personal" : row.name,
        kind: row.kind,
        canEdit: row.canEdit,
        waiting:
          !keys || row.keyVersion === null || !keys.keys.has(row.keyVersion),
      };
    })
    .sort((a, b) =>
      a.kind === b.kind
        ? a.name.localeCompare(b.name)
        : a.kind === "personal"
          ? -1
          : 1,
    );
}

/** The phone's view: the server copy, with unsent edits on top. Items without a key are left out. */
export function buildItems(
  items: ItemRow[],
  outbox: OutboxRow[],
  ring: KeyRing,
): ViewItem[] {
  const pending = new Map(outbox.map((row) => [row.id, row]));
  const out: ViewItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    seen.add(item.id);
    const edit = pending.get(item.id);
    const view = edit ? fromOutbox(edit, ring, item) : fromServer(item, ring);
    if (view) out.push(view);
  }
  for (const edit of outbox) {
    if (seen.has(edit.id)) continue;
    const view = fromOutbox(edit, ring, undefined);
    if (view) out.push(view);
  }
  return out.sort((a, b) =>
    a.data.name.localeCompare(b.data.name, undefined, { sensitivity: "base" }),
  );
}

function fromServer(item: ItemRow, ring: KeyRing): ViewItem | null {
  try {
    return {
      id: item.id,
      vaultId: item.vaultId,
      data: openBlob(
        ring,
        item.vaultId,
        item.id,
        item.version,
        item.keyVersion,
        item.blob,
      ),
      version: item.version,
      updatedAt: item.updatedAt,
      deletedAt: item.deletedAt,
      source: item.source,
      pending: false,
      error: null,
    };
  } catch {
    return null;
  }
}

function fromOutbox(
  edit: OutboxRow,
  ring: KeyRing,
  item: ItemRow | undefined,
): ViewItem | null {
  try {
    return {
      id: edit.id,
      vaultId: edit.vaultId,
      data: openBlob(
        ring,
        edit.vaultId,
        edit.id,
        edit.baseVersion + 1,
        edit.keyVersion,
        edit.blob,
      ),
      version: edit.baseVersion,
      updatedAt: edit.editedAt,
      deletedAt: edit.deleted ? (item?.deletedAt ?? edit.editedAt) : null,
      source: item?.source ?? "user",
      pending: true,
      error: edit.error,
    };
  } catch {
    return item ? fromServer(item, ring) : null;
  }
}

export function searchItems(
  items: ViewItem[],
  query: string,
  vaultId: string | null,
) {
  return items.filter(
    (item) =>
      !item.deletedAt &&
      (!vaultId || item.vaultId === vaultId) &&
      matchesQuery(item.data, query),
  );
}

/** The server purges trashed items 30 days after deletedAt (SPEC.md "Items"). */
export function daysLeftInTrash(deletedAt: string, now = Date.now()) {
  return Math.max(
    0,
    30 - Math.floor((now - Date.parse(deletedAt)) / 86_400_000),
  );
}
