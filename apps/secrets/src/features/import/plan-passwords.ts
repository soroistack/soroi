import type { ItemData } from "@soroi/secrets-crypto";
import type { SkippedItem } from "@soroi/ui";
import type { PasswordFile } from "~/features/import/read-passwords-csv";
import type { DecryptedItem, ItemChange } from "~/features/items/items-client";
import { passkeysOf } from "@soroi/secrets-crypto";

// Kept inside the sealed item, so the server never learns what was imported. `hash` is of the item
// as it came in: another hash now means someone changed it here.
type Imported = { id: string; hash: string };

const importedOf = (data: ItemData | null) =>
  data?.imported as Imported | undefined;

async function contentHash(data: ItemData) {
  const content = JSON.stringify([
    data.kind,
    data.name,
    data.urls,
    data.username,
    data.fields
      .map((field) => [field.id, field.value])
      .sort(([a], [b]) => a!.localeCompare(b!)),
    data.notes,
    data.tags,
    passkeysOf(data).map((passkey) => passkey.credentialId),
  ]);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(content),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function planPasswords(
  file: PasswordFile,
  items: DecryptedItem[],
) {
  const known = new Map(
    items.flatMap((item) => {
      const imported = importedOf(item.data);
      return imported ? [[imported.id, item] as const] : [];
    }),
  );
  const changes: ItemChange[] = [];
  const skipped: SkippedItem[] = [...file.skipped];
  let same = 0;
  for (const { importId, data } of file.rows) {
    const hash = await contentHash(data);
    const next: ItemData = { ...data, imported: { id: importId, hash } };
    const old = known.get(importId);
    if (!old?.data) {
      changes.push({ baseVersion: 0, before: null, data: next });
      continue;
    }
    if (old.row.deletedAt !== null) {
      skipped.push({ name: data.name, reason: "it is in the trash here" });
      continue;
    }
    const before = importedOf(old.data)!.hash;
    if (hash === before) same++;
    else if ((await contentHash(old.data)) !== before)
      skipped.push({
        name: data.name,
        reason: "changed here after the last import, so it stays as it is",
      });
    else
      changes.push({
        itemId: old.row.id,
        baseVersion: old.row.version,
        before: old.data,
        data: { ...old.data, ...next },
      });
  }
  const created = changes.filter((change) => !change.itemId).length;
  return {
    changes,
    created,
    updated: changes.length - created,
    same,
    skipped,
  };
}
