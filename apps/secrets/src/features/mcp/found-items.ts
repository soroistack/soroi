// A device's answer to find_items, reduced to the keys an agent may see. A value never passes,
// even from a device with a bug.
export interface FoundItem {
  id: string;
  vault: string;
  name: string;
  kind: string;
  sites: string[];
  username: string;
  fields: string[];
  ref: string;
  endToEnd: boolean;
}

const text = (value: unknown, max = 500) =>
  typeof value === "string" ? value.slice(0, max) : "";

const texts = (value: unknown) =>
  Array.isArray(value) ? value.map((item) => text(item)).filter(Boolean) : [];

export function cleanFoundItems(output: unknown): FoundItem[] {
  const items = (output as { items?: unknown })?.items;
  if (!Array.isArray(items)) return [];
  return items.slice(0, 200).map((item: Record<string, unknown>) => ({
    id: text(item.id, 64),
    vault: text(item.vault, 120),
    name: text(item.name, 120),
    kind: text(item.kind, 20),
    sites: texts(item.sites),
    username: text(item.username, 200),
    fields: texts((item.fields as unknown[] | undefined)?.map((field) =>
      typeof field === "string" ? field : (field as { id?: unknown })?.id,
    )),
    ref: text(item.ref),
    endToEnd: true,
  }));
}
