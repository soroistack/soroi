import type { ItemData } from "@soroi/secrets-crypto";
import { expect, test } from "vitest";
import { openShare, sealShare } from "~/features/shares/open-share";

const item: ItemData = {
  kind: "login",
  name: "Stripe",
  urls: [],
  username: "ops",
  fields: [
    { id: "password", label: "Password", type: "secret", value: "pä$$" },
  ],
  notes: "",
  tags: [],
};

test("a share link opens with its key", () => {
  const { shareId, key, sealed } = sealShare(item);
  expect(openShare(sealed, key, shareId)).toEqual(item);
});

test("a share leaves out where the item was imported from", () => {
  const imported = { id: "ops", hash: "of the older password" };
  const { shareId, key, sealed } = sealShare({ ...item, imported });
  expect(openShare(sealed, key, shareId)).toEqual(item);
});

test("a share does not open under another share id", () => {
  const { key, sealed } = sealShare(item);
  expect(() => openShare(sealed, key, "other")).toThrow();
});
