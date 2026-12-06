import type { ItemData, ItemKind } from "@soroi/secrets-crypto";
import type { ViewItem, ViewVault } from "~/features/vault/view";
import { MAIN_FIELD } from "~/features/items/item";

// The parts of SPEC.md "Relay" that need no network. They follow apps/secrets relay-client.ts,
// so an agent gets the same answer from the phone and from a browser tab.

export type FoundItem = {
  id: string;
  vault: string;
  name: string;
  kind: ItemKind;
  sites: string[];
  username: string;
  fields: string[];
  ref: string;
};

const refOf = (vault: string, data: ItemData) =>
  `secret://${vault}/${data.name}/${MAIN_FIELD[data.kind]?.id ?? "password"}`;

const live = (items: ViewItem[], vaultId: string) =>
  items.filter((item) => item.vaultId === vaultId && !item.deletedAt);

/** Names, sites and field ids only. A field value never leaves the phone. */
export function findItems(
  vaults: ViewVault[],
  items: ViewItem[],
  input: Record<string, unknown>,
): { items: FoundItem[] } {
  const ids = new Set(
    Array.isArray(input.vaultIds) ? (input.vaultIds as string[]) : [],
  );
  const wanted = String(input.query ?? "")
    .trim()
    .toLowerCase();
  const found = vaults
    .filter((vault) => ids.has(vault.id) && !vault.waiting)
    .flatMap((vault) =>
      live(items, vault.id).flatMap(({ id, data }) => {
        const haystack = [data.name, data.username, ...data.urls]
          .join(" ")
          .toLowerCase();
        if (wanted && !haystack.includes(wanted)) return [];
        return [
          {
            id,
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
  return { items: found };
}

/** `ref` is an item id or a name, as the agent wrote it. */
export function findItem(
  vaults: ViewVault[],
  items: ViewItem[],
  vaultId: string,
  ref: string,
) {
  const vault = vaults.find((row) => row.id === vaultId && !row.waiting);
  if (!vault) throw new Error("This phone cannot open that vault.");
  const rows = live(items, vault.id);
  const wanted = ref.trim().toLowerCase();
  const item =
    rows.find((row) => row.id === ref.trim()) ??
    rows.find((row) => row.data.name.toLowerCase() === wanted);
  if (!item) throw new Error(`No item "${ref}" in ${vault.name}.`);
  return { vault, item };
}

/** `save_item` on an existing item: fields left out keep their value. */
export function applyAgentEdit(
  before: ItemData,
  input: Record<string, unknown>,
): ItemData {
  const text = (key: string) =>
    typeof input[key] === "string" ? (input[key] as string) : undefined;
  const fields = before.fields.map((field) => ({ ...field }));
  const given =
    input.fields && typeof input.fields === "object"
      ? (input.fields as Record<string, unknown>)
      : {};
  for (const [id, value] of Object.entries(given)) {
    if (typeof value !== "string") continue;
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

export type Version = {
  version: number;
  data: ItemData | null;
  source: string;
  deleted: boolean;
  updatedAt: string;
};

/**
 * `undo_changes`: the version to go back to, or null for an item the agent added (it goes to the trash).
 * Returns undefined when the item is not the agent's to undo.
 */
export function undoTarget(
  item: Pick<ViewItem, "source" | "updatedAt">,
  history: Version[],
  source: string,
  since: number,
): Version | null | undefined {
  if (item.source !== source) return undefined;
  if (new Date(item.updatedAt).getTime() < since) return undefined;
  const ordered = [...history].sort((a, b) => b.version - a.version);
  const before = ordered.find(
    (version) =>
      version.source !== source ||
      new Date(version.updatedAt).getTime() < since,
  );
  return before ?? null;
}
