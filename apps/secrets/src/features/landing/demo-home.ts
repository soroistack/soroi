import type { ItemData } from "@soroi/secrets-crypto";
import { ITEM_KINDS } from "~/features/items/item-kinds";

export interface HomeItem {
  id: string;
  data: Pick<ItemData, "kind" | "name" | "username">;
  // How the item looks while the vault is locked. Made-up boxes, no vault holds them.
  box: string;
  otp?: string;
}

// Mari's own vault, in the order of the app.
export const homeItems: HomeItem[] = [
  {
    id: "item-mail",
    data: { kind: "login", name: "E-mail", username: "mari.tamm" },
    box: "x1.9rKgS8i6b_xwR0llMTpQgizABmaBQ2NQAkfz1sreiINWyq9bfQCafNqzbgb5X3Nbnwx98Nxx8lPeyJQuj9nArOR7buMzwrklf",
    otp: "otpauth://totp/E-mail?secret=JBSWY3DPEHPK3PXP",
  },
  {
    id: "item-power",
    data: { kind: "login", name: "Electricity", username: "mari.tamm" },
    box: "x1.SNd4k5Efr37738keAwWyZGd-4CjbWp7Mbj4l8rOGBgKzFADNBFercocPNr5RBYq94Is8nk2_lC5XQikDbLPZtLmlcGm6t28sv",
  },
  {
    id: "item-wifi",
    data: { kind: "login", name: "Home Wi-Fi", username: "Tamm-kodu" },
    box: "x1.SGN5UaV4GNfK2AL6WAtHgDFZzD4aBJFciep94v-eccCxxurVP3jCoBf9NDUXAIs1aT2TIuTjh47LkABRlcCm5WPvqC5ECk0aS",
  },
  {
    id: "item-passport",
    data: { kind: "note", name: "Passport numbers", username: "" },
    box: "x1.6f3-wgWFy4rCMWQyVmxlUfIV6t0eXlV0JCI_yVTg7QDUyctITXavPxpTywy_14kboZQ__9qIJpQiZ7IlvwGaKQFfXyOHE8Ziw",
  },
  {
    id: "item-school",
    data: { kind: "login", name: "School portal", username: "mari.tamm" },
    box: "x1.IMvls89e03C3YWooE9iRIP9peU9ZIF-P4BnjKS40D6uOfeijuEixZ7r-AWP7_RzGYFXD6y6aFDLgW2jr8JnVIrVzIBwwA_P_G",
    otp: "otpauth://totp/School?secret=GEZDGNBVGY3TQOJQ",
  },
];

// The login the visitor changes, newest version first. Both passwords are easy to guess.
export const schoolVersions = [
  { version: 2, value: "liis2014!", at: new Date("2024-08-29T17:10:00Z") },
  { version: 1, value: "liis2014", at: new Date("2023-08-31T16:42:00Z") },
];

// The login that Mari shares with a neighbour who has no account.
export const alarm: ItemData = {
  kind: "login",
  name: "Summer house alarm",
  urls: [],
  username: "Võsu",
  fields: [{ ...ITEM_KINDS.login.field, value: "close-the-hatch-first" }],
  notes: "",
  tags: [],
};
