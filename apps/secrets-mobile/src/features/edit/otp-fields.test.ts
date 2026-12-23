import type { ItemData } from "@soroi/secrets-crypto";
import { newOtpField } from "@soroi/secrets-crypto";
import { expect, it } from "vitest";
import { withOtpLinks } from "~/features/edit/otp-fields";

const github = (otp: string): ItemData => ({
  kind: "login",
  name: "GitHub",
  urls: [],
  username: "mari",
  fields: [newOtpField(otp)],
  notes: "",
  tags: [],
});

it("stores a typed key as a link and refuses anything else", () => {
  const saved = withOtpLinks(github("jbsw y3dp ehpk 3pxp"), null);
  expect(saved?.fields[0]?.value).toBe(
    "otpauth://totp/GitHub%3Amari?secret=JBSWY3DPEHPK3PXP&issuer=GitHub",
  );
  expect(withOtpLinks(github("not a key!"), null)).toBeNull();
  expect(withOtpLinks(github(" "), null)?.fields).toEqual([]);
  // A value from another app that this phone cannot read does not block other edits.
  const old = github("steam://X");
  expect(withOtpLinks(old, old)).toEqual(old);
});
