import type { ImportedCode, ItemData } from "@soroi/secrets-crypto";
import { describe, expect, it } from "vitest";
import { itemFromCode, matchItem, withCode } from "~/features/otp/match-items";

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
    expect(matchItem(code("GitHub", "kaarel"), items)).toBe("b");
    expect(matchItem(code("GitHub", "work"), items)).toBe("a");
    expect(matchItem(code("GitHub"), items)).toBe("a");
    expect(matchItem(code("Discord", "kaarel"), items)).toBeNull();
    expect(matchItem(code("", "kaarel"), items)).toBeNull();
  });

  it("prefers items without a code", () => {
    const items = [
      { id: "a", data: login("GitHub", "", [], true) },
      { id: "b", data: login("GitHub") },
    ];
    expect(matchItem(code("GitHub"), items)).toBe("b");
  });
});

describe("item changes", () => {
  it("replaces the code and keeps other fields", () => {
    const next = withCode(login("GitHub", "", [], true), "otpauth://new");
    expect(next.fields.map((field) => field.value)).toEqual([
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
    expect(item.username).toBe("kaarel");
    expect(item.fields.map((field) => field.type)).toEqual(["secret", "totp"]);
  });
});
