import type { ItemData } from "@soroi/secrets-crypto";
import type { MemberColorId } from "@soroi/suite";
import { ITEM_KINDS } from "~/features/items/item-kinds";

export interface DemoPerson {
  name: string;
  email: string;
  color: MemberColorId;
}

export const mari: DemoPerson = {
  name: "Mari Tamm",
  email: "mari@vosusaunad.ee",
  color: "orange",
};
export const peeter: DemoPerson = {
  name: "Peeter Saar",
  email: "peeter@vosusaunad.ee",
  color: "teal",
};

export const joinedAt = new Date("2026-05-04T06:12:00Z");
export const revokedAt = new Date("2026-12-18T14:05:00Z");

const daysBefore = (days: number) =>
  new Date(revokedAt.getTime() - days * 86_400_000);

export interface DemoProject {
  id: string;
  name: string;
  canEdit: boolean;
  grantedAt: Date;
}

export const projects: DemoProject[] = [
  {
    id: "booking",
    name: "Booking site",
    canEdit: true,
    grantedAt: new Date("2026-05-04T06:20:00Z"),
  },
  {
    id: "social",
    name: "Social media",
    canEdit: false,
    grantedAt: new Date("2026-08-17T11:41:00Z"),
  },
];

export interface DemoItem {
  id: string;
  project: DemoProject;
  valueChangedAt: Date;
  opened: number;
  data: ItemData;
}

function demoItem(
  item: Omit<DemoItem, "data">,
  data: Pick<ItemData, "kind" | "name"> & { username?: string; value: string },
): DemoItem {
  return {
    ...item,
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

const [booking, social] = projects as [DemoProject, DemoProject];

// What Peeter could see, in the order of the rotation list: the most opened first.
export const seenItems: DemoItem[] = [
  demoItem(
    {
      id: "bank",
      project: booking,
      valueChangedAt: daysBefore(214),
      opened: 9,
    },
    {
      kind: "api_key",
      name: "Bank link key",
      value: "the-old-key-peeter-knows",
    },
  ),
  demoItem(
    { id: "env", project: booking, valueChangedAt: daysBefore(96), opened: 4 },
    {
      kind: "env",
      name: "Production .env",
      value: "MAIL_KEY=the-old-one\nMAP_KEY=also-old",
    },
  ),
  demoItem(
    {
      id: "host",
      project: booking,
      valueChangedAt: daysBefore(411),
      opened: 2,
    },
    {
      kind: "login",
      name: "Web hosting",
      username: "vosu",
      value: "sauna-on-the-beach",
    },
  ),
  demoItem(
    {
      id: "photos",
      project: social,
      valueChangedAt: daysBefore(38),
      opened: 0,
    },
    {
      kind: "login",
      name: "Instagram",
      username: "vosusaunad",
      value: "birch-and-steam",
    },
  ),
];

// The login that Mari shares with an accountant who has no account.
export const invoices: ItemData = {
  kind: "login",
  name: "E-invoices",
  urls: [],
  username: "vosusaunad",
  fields: [{ ...ITEM_KINDS.login.field, value: "steam-comes-first" }],
  notes: "",
  tags: [],
};
