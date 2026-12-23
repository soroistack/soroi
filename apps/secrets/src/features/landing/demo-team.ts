import type { ItemData } from "@soroi/secrets-crypto";
import { ITEM_KINDS } from "~/features/items/item-kinds";

export const LEAVER = "Peeter Saar";
export const revokedAt = new Date("2026-12-18T14:05:00Z");

export interface DemoItem {
  id: string;
  project: string;
  valueChangedAt: Date;
  opened: number;
  data: ItemData;
}

function demoItem(
  item: Pick<DemoItem, "id" | "project" | "opened"> & { age: number },
  data: Pick<ItemData, "kind" | "name"> & { username?: string; value: string },
): DemoItem {
  return {
    id: item.id,
    project: item.project,
    opened: item.opened,
    valueChangedAt: new Date(revokedAt.getTime() - item.age * 86_400_000),
    data: {
      kind: data.kind,
      name: data.name,
      urls: [],
      username: data.username ?? "",
      fields: [{ ...ITEM_KINDS[data.kind].field, value: data.value }],
      notes: "",
      tags: [],
    },
  };
}

// What Peeter could see, in the order of the rotation list: the most opened first.
export const seenItems: DemoItem[] = [
  demoItem(
    { id: "bank", project: "Booking site", age: 214, opened: 9 },
    {
      kind: "api_key",
      name: "Bank link key",
      value: "the-old-key-peeter-knows",
    },
  ),
  demoItem(
    { id: "env", project: "Booking site", age: 96, opened: 4 },
    {
      kind: "env",
      name: "Production .env",
      value: "MAIL_KEY=the-old-one\nMAP_KEY=also-old",
    },
  ),
  demoItem(
    { id: "host", project: "Booking site", age: 411, opened: 2 },
    {
      kind: "login",
      name: "Web hosting",
      username: "vosu",
      value: "sauna-on-the-beach",
    },
  ),
  demoItem(
    { id: "photos", project: "Social media", age: 38, opened: 0 },
    {
      kind: "login",
      name: "Instagram",
      username: "vosusaunad",
      value: "birch-and-steam",
    },
  ),
];
