import { describe, expect, it } from "vitest";
import {
  isSecretKey,
  redactSecrets,
} from "~/features/audit/server/record-event";

describe("isSecretKey", () => {
  it.each([
    "token",
    "hetznerToken",
    "access_token",
    "password",
    "rootPassword",
    "secret",
    "clientSecret",
    "apiKey",
    "api_key",
    "API-KEY",
    "encryptedToken",
    "encrypted_password",
    "privateKey",
    "authorization",
    "Cookie",
    "cipherPass",
  ])("treats %s as secret", (key) => {
    expect(isSecretKey(key)).toBe(true);
  });

  it.each(["tokenId", "name", "planId", "secretary", "keyId", "passwordSet"])(
    "keeps %s",
    (key) => {
      expect(isSecretKey(key)).toBe(false);
    },
  );
});

describe("redactSecrets", () => {
  it("strips secret keys at every level, in objects and arrays", () => {
    expect(
      redactSecrets({
        name: "web-1",
        token: "hcloud-abc",
        server: {
          rootPassword: "hunter2",
          labels: { env: "prod" },
          volumes: [{ id: 1, encryptedKey: "v1:x" }],
        },
        tokenId: "t1",
      }),
    ).toEqual({
      name: "web-1",
      server: { labels: { env: "prod" }, volumes: [{ id: 1 }] },
      tokenId: "t1",
    });
  });

  it("returns JSON values only", () => {
    expect(
      redactSecrets({
        at: new Date("2026-10-29T10:00:00.000Z"),
        big: 10n,
        missing: undefined,
        fn: () => 1,
      }),
    ).toEqual({ at: "2026-10-29T10:00:00.000Z", big: "10" });
  });

  it("does not leak a secret anywhere in the output", () => {
    const output = JSON.stringify(
      redactSecrets({
        a: [{ b: { c: { apiKey: "SUPER-SECRET" } } }],
        password: "SUPER-SECRET",
      }),
    );
    expect(output).not.toContain("SUPER-SECRET");
  });

  it("stops at a fixed depth", () => {
    let deep: Record<string, unknown> = { password: "x" };
    for (let i = 0; i < 20; i++) deep = { next: deep };
    expect(JSON.stringify(redactSecrets(deep))).not.toContain("password");
  });
});
