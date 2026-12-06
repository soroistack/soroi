import type { ItemData, ItemKind } from "@soroi/secrets-crypto";
import type { DecryptedItem } from "~/features/items/items-client";
import type { PulledVault } from "~/features/items/vault-types";
import type { Unlocked } from "~/features/keys/keys-store";
import type { OpenVault } from "~/features/keys/vault-keys";
import type { RelayRequest } from "~/features/relay/relay-types";
import { openItem } from "@soroi/secrets-crypto";
import { ITEM_KINDS } from "~/features/items/item-kinds";
import { decryptItems, saveItem } from "~/features/items/items-client";
import { openVault } from "~/features/keys/vault-keys";
import { trpcClient } from "~/platform/trpc-client";

// What this tab does for one agent request. Trash and undo wait for the person's approval.
export interface RelayPlan {
  needsApproval: boolean;
  summary: string;
  run(): Promise<unknown>;
}

interface OpenedVault {
  vault: PulledVault;
  open: OpenVault;
  items: DecryptedItem[];
  name: string;
}

async function openAll(unlocked: Unlocked): Promise<OpenedVault[]> {
  const { vaults } = await trpcClient.e2e.sync.pull.query({});
  return vaults.flatMap((vault) => {
    const open = openVault(vault, unlocked.keys);
    if (!open) return [];
    return [
      {
        vault,
        open,
        items: decryptItems(vault, open),
        name: vault.kind === "personal" ? "Personal" : vault.name,
      },
    ];
  });
}

function findItem(opened: OpenedVault[], vaultId: string, ref: string) {
  const vault = opened.find((row) => row.vault.id === vaultId);
  if (!vault) throw new Error("This device cannot open that vault.");
  const live = vault.items.filter(
    (row) => row.data && row.row.deletedAt === null,
  );
  const wanted = ref.trim().toLowerCase();
  const found =
    live.find((row) => row.row.id === ref.trim()) ??
    live.find((row) => row.data!.name.toLowerCase() === wanted);
  if (!found) throw new Error(`No item "${ref}" in ${vault.name}.`);
  return { vault, item: found as DecryptedItem & { data: ItemData } };
}

const refOf = (vault: string, data: ItemData) =>
  `secret://${vault}/${data.name}/${ITEM_KINDS[data.kind]?.field.id ?? "password"}`;

function findItems(opened: OpenedVault[], input: Record<string, unknown>) {
  const ids = new Set(input.vaultIds as string[]);
  const wanted = String(input.query ?? "")
    .trim()
    .toLowerCase();
  const items = opened
    .filter((vault) => ids.has(vault.vault.id))
    .flatMap((vault) =>
      vault.items.flatMap(({ row, data }) => {
        if (!data || row.deletedAt !== null) return [];
        const haystack = [data.name, data.username, ...data.urls]
          .join(" ")
          .toLowerCase();
        if (wanted && !haystack.includes(wanted)) return [];
        // Only names and ids leave this tab. Never a field value.
        return [
          {
            id: row.id,
            vault: vault.name,
            name: data.name,
            kind: data.kind,
            sites: data.urls,
            username: data.username,
            fields: data.fields.map((field) => field.id),
            ref: refOf(vault.name, data),
          },
        ];
      }),
    );
  return { items };
}

function merged(before: ItemData, input: Record<string, unknown>): ItemData {
  const text = (key: string) =>
    typeof input[key] === "string" ? (input[key] as string) : undefined;
  const fields = before.fields.map((field) => ({ ...field }));
  for (const [id, value] of Object.entries(
    (input.fields as Record<string, string> | undefined) ?? {},
  )) {
    const field = fields.find((row) => row.id === id);
    if (field) field.value = value;
    else fields.push({ id, label: id, type: "secret", value });
  }
  const url = text("url");
  return {
    ...before,
    kind: (text("kind") as ItemKind | undefined) ?? before.kind,
    name: text("name") ?? before.name,
    urls: url ? [url, ...before.urls.slice(1)] : before.urls,
    username: text("username") ?? before.username,
    notes: text("notes") ?? before.notes,
    fields,
  };
}

// Puts back each item this agent changed last, as it was before the agent's first change in the window.
// Items someone changed after the agent stay as they are.
async function undoChanges(
  opened: OpenedVault[],
  request: RelayRequest,
  hours: number,
) {
  const since = Date.now() - hours * 3_600_000;
  let restored = 0;
  for (const vault of opened) {
    if (!vault.vault.canEdit) continue;
    for (const { row, data } of vault.items) {
      if (row.source !== request.source) continue;
      if (new Date(row.updatedAt).getTime() < since) continue;
      const versions = await trpcClient.e2e.items.history.query({
        itemId: row.id,
      });
      const ordered = [...versions].sort((a, b) => b.version - a.version);
      const firstOther = ordered.findIndex(
        (version) =>
          version.source !== request.source ||
          new Date(version.updatedAt).getTime() < since,
      );
      const target = firstOther === -1 ? null : ordered[firstOther]!;
      const targetData = target
        ? openItem(
            {
              vaultKey: vault.open.keys.get(target.keyVersion)!,
              inbox: () => vault.open.inbox(target.keyVersion),
            },
            { vaultId: vault.vault.id, itemId: row.id, version: target.version },
            target.blob,
          )
        : data;
      if (!targetData) continue;
      await saveItem({
        vault: vault.vault,
        open: vault.open,
        itemId: row.id,
        baseVersion: row.version,
        before: data,
        data: targetData,
        // An item the agent added goes to the trash.
        deleted: target ? target.deleted : true,
      });
      restored++;
    }
  }
  return { restored };
}

export async function planRelay(
  request: RelayRequest,
  unlocked: Unlocked,
): Promise<RelayPlan> {
  const opened = await openAll(unlocked);
  const input = request.input;
  switch (request.tool) {
    case "find_items":
      return {
        needsApproval: false,
        summary: "",
        run: async () => findItems(opened, input),
      };
    case "save_item": {
      const { vault, item } = findItem(
        opened,
        String(input.vaultId),
        String(input.item),
      );
      return {
        needsApproval: false,
        summary: "",
        run: async () => {
          await saveItem({
            vault: vault.vault,
            open: vault.open,
            itemId: item.row.id,
            baseVersion: item.row.version,
            before: item.data,
            data: merged(item.data, input),
            relayRequestId: request.requestId,
          });
          return { ok: true };
        },
      };
    }
    case "trash_item": {
      const { vault, item } = findItem(
        opened,
        String(input.vaultId),
        String(input.item),
      );
      return {
        needsApproval: true,
        summary: `${request.agent} wants to move "${item.data.name}" in ${vault.name} to the trash.`,
        run: async () => {
          await saveItem({
            vault: vault.vault,
            open: vault.open,
            itemId: item.row.id,
            baseVersion: item.row.version,
            before: item.data,
            data: item.data,
            deleted: true,
            relayRequestId: request.requestId,
          });
          return { ok: true };
        },
      };
    }
    case "undo_changes": {
      const hours = Number(input.hours) || 24;
      return {
        needsApproval: true,
        summary: `${request.agent} wants to undo its changes of the last ${hours} hours.`,
        run: () => undoChanges(opened, request, hours),
      };
    }
  }
}
