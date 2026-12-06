import type {
  ItemRow,
  LocalStore,
  OutboxRow,
  VaultRow,
} from "~/features/store/types";
import { deleteDatabaseAsync, openDatabaseSync } from "expo-sqlite";

// Only ciphertext and the columns the server keeps plain are stored here. Names, sites and secrets stay in boxes.

const NAME = "secrets.db";
let db = openDatabaseSync(NAME);

const SCHEMA = `
  pragma journal_mode = wal;
  create table if not exists meta (key text primary key, value text not null);
  create table if not exists vault (id text primary key, row text not null);
  create table if not exists item (id text primary key, vault_id text not null, row text not null);
  create table if not exists outbox (id text primary key, vault_id text not null, row text not null);
`;

let ready: Promise<void> | null = null;
function init() {
  ready ??= db.execAsync(SCHEMA);
  return ready;
}

async function rows<T>(table: "vault" | "item" | "outbox") {
  await init();
  const found = await db.getAllAsync<{ row: string }>(
    `select row from ${table}`,
  );
  return found.map((r) => JSON.parse(r.row) as T);
}

export const sqliteStore: LocalStore = {
  vaults: () => rows<VaultRow>("vault"),
  async saveVault(vault) {
    await init();
    await db.runAsync(
      "insert or replace into vault (id, row) values (?, ?)",
      vault.id,
      JSON.stringify(vault),
    );
  },
  async removeVault(id) {
    await init();
    await db.withTransactionAsync(async () => {
      await db.runAsync("delete from vault where id = ?", id);
      await db.runAsync("delete from item where vault_id = ?", id);
      await db.runAsync("delete from outbox where vault_id = ?", id);
    });
  },
  items: () => rows<ItemRow>("item"),
  async saveItems(items) {
    if (items.length === 0) return;
    await init();
    await db.withTransactionAsync(async () => {
      for (const item of items) {
        await db.runAsync(
          "insert or replace into item (id, vault_id, row) values (?, ?, ?)",
          item.id,
          item.vaultId,
          JSON.stringify(item),
        );
      }
    });
  },
  async removeItems(ids) {
    if (ids.length === 0) return;
    await init();
    await db.withTransactionAsync(async () => {
      for (const id of ids)
        await db.runAsync("delete from item where id = ?", id);
    });
  },
  outbox: () => rows<OutboxRow>("outbox"),
  async saveOutbox(row) {
    await init();
    await db.runAsync(
      "insert or replace into outbox (id, vault_id, row) values (?, ?, ?)",
      row.id,
      row.vaultId,
      JSON.stringify(row),
    );
  },
  async removeOutbox(id) {
    await init();
    await db.runAsync("delete from outbox where id = ?", id);
  },
};

export async function getMeta<T>(key: string): Promise<T | null> {
  await init();
  const row = await db.getFirstAsync<{ value: string }>(
    "select value from meta where key = ?",
    key,
  );
  return row ? (JSON.parse(row.value) as T) : null;
}

export async function setMeta(key: string, value: unknown) {
  await init();
  await db.runAsync(
    "insert or replace into meta (key, value) values (?, ?)",
    key,
    JSON.stringify(value),
  );
}

/** Removes the whole local copy: on sign-out, or when the server refuses this phone's token. */
export async function wipeStore() {
  await init();
  await db.closeAsync();
  await deleteDatabaseAsync(NAME);
  db = openDatabaseSync(NAME);
  ready = null;
}
