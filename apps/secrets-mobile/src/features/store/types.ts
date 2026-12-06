import type { ServerItem, ServerKey } from "~/features/api/e2e";

// The local copy: the server's ciphertext as it is (SPEC.md "Local copy"), plus the phone's unsent edits.

export type VaultRow = {
  id: string;
  kind: "personal" | "team";
  name: string;
  canEdit: boolean;
  keyVersion: number | null;
  rotateDue: boolean;
  keys: ServerKey[];
  cursor: number;
};

export type ItemRow = ServerItem & { vaultId: string };

/** An edit made on the phone and not yet accepted by the server. `blob` is sealed for version baseVersion + 1. */
export type OutboxRow = {
  id: string;
  vaultId: string;
  baseVersion: number;
  keyVersion: number;
  blob: string;
  valueChanged: boolean;
  deleted: boolean;
  editedAt: string;
  /** The server blob the edit started from, for the three-way merge. Null for a new item. */
  baseBlob: string | null;
  baseKeyVersion: number | null;
  baseDeleted: boolean;
  /** Why the server refused it. The row stays so the edit is not lost. */
  error: string | null;
};

export type LocalStore = {
  vaults(): Promise<VaultRow[]>;
  saveVault(vault: VaultRow): Promise<void>;
  removeVault(id: string): Promise<void>;
  items(): Promise<ItemRow[]>;
  saveItems(rows: ItemRow[]): Promise<void>;
  removeItems(ids: string[]): Promise<void>;
  outbox(): Promise<OutboxRow[]>;
  saveOutbox(row: OutboxRow): Promise<void>;
  removeOutbox(id: string): Promise<void>;
};
