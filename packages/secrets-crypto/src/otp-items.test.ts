import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ImportedCode } from "./otp-import";
import { itemFromCode, itemWithCode, matchItem, withCode } from "./otp-items";
import type { ItemData } from "./vault";

const login = (
  name: string,
  username = "",
  urls: string[] = [],
  totp = false,
): ItemData => ({
  kind: "login",
  name,
  urls,
  username,
  fields: [
    { id: "password", label: "Password", type: "secret", value: "pw" },
    ...(totp
      ? [
          {
            id: "totp",
            label: "One-time code",
            type: "totp" as const,
            value: "X",
          },
        ]
      : []),
  ],
  notes: "",
  tags: [],
});

const code = (issuer: string, account = ""): ImportedCode => ({
  otp: "otpauth://totp/x?secret=JBSWY3DPEHPK3PXP",
  issuer,
  account,
});

describe("matchItem", () => {
  it("matches by name, site and username", () => {
    const items = [
      { id: "a", data: login("GitHub work", "work") },
      { id: "b", data: login("Code", "kaarel", ["https://github.com/login"]) },
      { id: "c", data: login("GitLab", "kaarel") },
    ];
    assert.equal(matchItem(code("GitHub", "kaarel"), items), "b");
    assert.equal(matchItem(code("GitHub", "work"), items), "a");
    assert.equal(matchItem(code("GitHub"), items), "a");
    assert.equal(matchItem(code("Discord", "kaarel"), items), null);
    assert.equal(matchItem(code("", "kaarel"), items), null);
  });

  it("never picks an item with a code", () => {
    const items = [{ id: "a", data: login("GitHub", "", [], true) }];
    assert.equal(matchItem(code("GitHub"), items), null);
    items.push({ id: "b", data: login("GitHub") });
    assert.equal(matchItem(code("GitHub"), items), "b");
  });

  it("finds the item that already has the code under another name", () => {
    const held = { id: "a", data: withCode(login("Work"), "jbsw y3dp ehpk 3pxp") };
    const items = [{ id: "b", data: login("GitHub", "", [], true) }, held];
    assert.equal(itemWithCode(code("GitHub", "kaarel"), items), held);
    assert.equal(itemWithCode({ ...code("GitHub"), otp: "GEZDGNBV" }, items), undefined);
  });
});

describe("item changes", () => {
  it("replaces the code and keeps other fields", () => {
    const next = withCode(login("GitHub", "", [], true), "otpauth://new");
    assert.deepEqual(next.fields.map((field) => field.value), [
      "pw",
      "otpauth://new",
    ]);
  });

  it("makes a login from an imported code", () => {
    const item = itemFromCode({
      ...code("GitHub", "kaarel"),
      password: "pw",
      urls: ["https://github.com"],
    });
    assert.equal(item.username, "kaarel");
    assert.deepEqual(item.fields.map((field) => field.type), ["secret", "totp"]);
  });
});
