import type { ItemData, Keypair } from "@soroi/secrets-crypto";
import type { PushItem, ServerItem, ServerVault } from "~/features/api/e2e";
import type {
  ItemRow,
  LocalStore,
  OutboxRow,
  VaultRow,
} from "~/features/store/types";
import {
  newKey,
  newKeypair,
  sealInboxPrivate,
  sealItem,
  sealItemToInbox,
  sealVaultKeyFor,
} from "@soroi/secrets-crypto";
import { describe, expect, it } from "vitest";
import { blankItem } from "~/features/items/item";
import {
  keyRing,
  openBlob,
  queueEdit,
  syncVaults,
} from "~/features/sync/engine";

const vaultId = "11111111-2222-4333-8444-555555555555";
const itemId = "aaaaaaaa-2222-4333-8444-555555555555";

function memoryStore(): LocalStore & {
  dump(): { items: ItemRow[]; outbox: OutboxRow[]; vaults: VaultRow[] };
} {
  const vaults = new Map<string, VaultRow>();
  const items = new Map<string, ItemRow>();
  const outbox = new Map<string, OutboxRow>();
  return {
    vaults: async () => [...vaults.values()],
    saveVault: async (v) => void vaults.set(v.id, v),
    removeVault: async (id) => {
      vaults.delete(id);
      for (const [key, row] of items) if (row.vaultId === id) items.delete(key);
      for (const [key, row] of outbox)
        if (row.vaultId === id) outbox.delete(key);
    },
    items: async () => [...items.values()],
    saveItems: async (rows) => rows.forEach((row) => items.set(row.id, row)),
    removeItems: async (ids) => ids.forEach((id) => items.delete(id)),
    outbox: async () => [...outbox.values()],
    saveOutbox: async (row) => void outbox.set(row.id, row),
    removeOutbox: async (id) => void outbox.delete(id),
    dump: () => ({
      items: [...items.values()],
      outbox: [...outbox.values()],
      vaults: [...vaults.values()],
    }),
  };
}

// The rules of apps/secrets e2e push: write only on top of the current version and with the current key.
function fakeServer(me: Keypair) {
  const key = newKey();
  const inbox = newKeypair();
  const vault: Omit<ServerVault, "items" | "cursor"> = {
    id: vaultId,
    kind: "personal",
    name: "Personal",
    canEdit: true,
    keyVersion: 1,
    rotateDue: false,
    keys: [
      {
        keyVersion: 1,
        inboxPublic: "",
        inboxPrivate: sealInboxPrivate(key, vaultId, 1, inbox.privateKey),
        previousKey: null,
        myGrant: sealVaultKeyFor(me.publicKey, vaultId, 1, key),
      },
    ],
  };
  const items = new Map<string, ServerItem & { seq: number }>();
  let seq = 0;
  let open = true;
  const write = (
    id: string,
    version: number,
    blob: string,
    source: string,
    deleted = false,
  ) => {
    const before = items.get(id);
    items.set(id, {
      id,
      version,
      keyVersion: 1,
      blob,
      source,
      createdBy: "u",
      createdAt: before?.createdAt ?? new Date().toISOString(),
      updatedBy: "u",
      updatedAt: new Date().toISOString(),
      deletedAt: deleted ? new Date().toISOString() : null,
      valueChangedAt: null,
      seq: ++seq,
    });
  };
  return {
    key,
    inbox,
    items,
    revoke: () => void (open = false),
    webEdit: (data: ItemData) => {
      const version = (items.get(itemId)?.version ?? 0) + 1;
      write(
        itemId,
        version,
        sealItem(key, { vaultId, itemId, version }, data),
        "user",
      );
    },
    agentSave: (id: string, data: ItemData) =>
      write(
        id,
        1,
        sealItemToInbox(
          inbox.publicKey,
          { vaultId, itemId: id, version: 1 },
          data,
        ),
        "agent:s1",
      ),
    api: {
      pull: async (cursors: Record<string, number>) => {
        if (!open) return { vaults: [] };
        const after = cursors[vaultId] ?? 0;
        const changed = [...items.values()].filter((row) => row.seq > after);
        return {
          vaults: [
            {
              ...vault,
              items: changed.map(({ seq: _seq, ...row }) => row),
              cursor: Math.max(after, ...changed.map((row) => row.seq)),
            },
          ],
        };
      },
      push: async (rows: PushItem[], relayRequestId?: string) => ({
        results: rows.map((row) => {
          if (row.keyVersion !== 1)
            return { id: row.id, status: "conflict" as const, reason: "key" };
          if ((items.get(row.id)?.version ?? 0) !== row.baseVersion) {
            return {
              id: row.id,
              status: "conflict" as const,
              reason: "changed",
            };
          }
          write(
            row.id,
            row.baseVersion + 1,
            row.blob,
            relayRequestId ? `agent:${relayRequestId}` : "user",
            row.deleted,
          );
          return {
            id: row.id,
            status: "accepted" as const,
            version: row.baseVersion + 1,
          };
        }),
      }),
    },
  };
}

const me = newKeypair();
const login = (patch: Partial<ItemData>): ItemData => ({
  ...blankItem("login"),
  name: "GitHub",
  ...patch,
});

describe("sync engine", () => {
  it("pushes a new item and keeps the accepted version", async () => {
    const store = memoryStore();
    const server = fakeServer(me);
    const ring = await syncVaults(store, server.api, me);
    await queueEdit(store, ring, {
      vaultId,
      itemId,
      data: login({}),
      deleted: false,
    });
    await syncVaults(store, server.api, me);
    expect(server.items.get(itemId)?.version).toBe(1);
    expect(store.dump().outbox).toHaveLength(0);
    const row = store.dump().items[0]!;
    expect(
      openBlob(
        keyRing(store.dump().vaults, me),
        vaultId,
        itemId,
        row.version,
        row.keyVersion,
        row.blob,
      ).name,
    ).toBe("GitHub");
  });

  it("merges an edit that raced a web edit", async () => {
    const store = memoryStore();
    const server = fakeServer(me);
    server.webEdit(login({ notes: "" }));
    const ring = await syncVaults(store, server.api, me);
    await queueEdit(store, ring, {
      vaultId,
      itemId,
      data: login({ name: "GitHub work" }),
      deleted: false,
    });
    server.webEdit(login({ notes: "from the web" }));
    await syncVaults(store, server.api, me);
    const row = server.items.get(itemId)!;
    expect(row.version).toBe(3);
    const merged = openBlob(
      keyRing(store.dump().vaults, me),
      vaultId,
      itemId,
      row.version,
      1,
      row.blob,
    );
    expect(merged.name).toBe("GitHub work");
    expect(merged.notes).toBe("from the web");
    expect(store.dump().outbox).toHaveLength(0);
  });

  it("seals an agent's item again with the vault key", async () => {
    const store = memoryStore();
    const server = fakeServer(me);
    server.agentSave(itemId, { ...blankItem("api_key"), name: "Stripe" });
    await syncVaults(store, server.api, me);
    const row = server.items.get(itemId)!;
    expect(row.version).toBe(2);
    expect(row.blob.startsWith("x1.")).toBe(true);
    expect(
      openBlob(
        keyRing(store.dump().vaults, me),
        vaultId,
        itemId,
        2,
        1,
        row.blob,
      ).name,
    ).toBe("Stripe");
  });

  it("moves an item to the trash and keeps a trashed item trashed after a merge", async () => {
    const store = memoryStore();
    const server = fakeServer(me);
    server.webEdit(login({}));
    const ring = await syncVaults(store, server.api, me);
    await queueEdit(store, ring, {
      vaultId,
      itemId,
      data: login({}),
      deleted: true,
    });
    await syncVaults(store, server.api, me);
    expect(server.items.get(itemId)?.deletedAt).not.toBeNull();
    expect(store.dump().items[0]?.deletedAt).not.toBeNull();
  });

  it("drops a vault the person lost access to", async () => {
    const store = memoryStore();
    const server = fakeServer(me);
    server.webEdit(login({}));
    await syncVaults(store, server.api, me);
    expect(store.dump().items).toHaveLength(1);
    server.revoke();
    await syncVaults(store, server.api, me);
    expect(store.dump().vaults).toHaveLength(0);
    expect(store.dump().items).toHaveLength(0);
  });

  it("pushes only the agent's item with the relay request id", async () => {
    const store = memoryStore();
    const server = fakeServer(me);
    server.webEdit(login({}));
    const ring = await syncVaults(store, server.api, me);
    const other = "bbbbbbbb-2222-4333-8444-555555555555";
    await queueEdit(store, ring, {
      vaultId,
      itemId: other,
      data: login({ name: "Mine" }),
      deleted: false,
    });
    await queueEdit(store, ring, {
      vaultId,
      itemId,
      data: login({ notes: "from the agent" }),
      deleted: false,
    });
    await syncVaults(store, server.api, me, { itemId, requestId: "r1" });
    expect(server.items.get(itemId)?.source).toBe("agent:r1");
    expect(server.items.has(other)).toBe(false);
    expect(store.dump().outbox.map((row) => row.id)).toEqual([other]);
    await syncVaults(store, server.api, me);
    expect(server.items.get(other)?.source).toBe("user");
  });
});
