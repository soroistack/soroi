import { describe, expect, test } from "bun:test";
import { createCore, safeNext } from "../src/core.js";
import { base32Decode, base32Encode, deriveKey, seal, unseal } from "../src/crypto.js";
import { bunSql } from "../src/db.js";
import { totpCode } from "../src/modules/two-factor.js";
import { hashPassword, needsRehash, verifyPassword } from "../src/password-hash.js";
import { allowlist } from "../src/methods.js";

describe("TOTP (RFC 6238 appendix B, SHA-1)", () => {
  const secret = Buffer.from("12345678901234567890");
  for (const [time, code] of [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
    [20000000000, "65353130"],
  ] as const) {
    test(`T=${time}`, () => expect(totpCode(secret, Math.floor(time / 30), 8)).toBe(code));
  }
});

describe("base32 (RFC 4648 vectors)", () => {
  for (const [plain, encoded] of [
    ["f", "MY"],
    ["fo", "MZXQ"],
    ["foo", "MZXW6"],
    ["foob", "MZXW6YQ"],
    ["fooba", "MZXW6YTB"],
    ["foobar", "MZXW6YTBOI"],
  ] as const) {
    test(plain, () => {
      expect(base32Encode(Buffer.from(plain))).toBe(encoded);
      expect(base32Decode(encoded).toString()).toBe(plain);
    });
  }
});

test("seal and unseal round trip, and reject tampering or another key", () => {
  const key = deriveKey("a".repeat(32), "x");
  const sealed = seal(key, "hello");
  expect(unseal(key, sealed)).toBe("hello");
  expect(unseal(deriveKey("b".repeat(32), "x"), sealed)).toBeNull();
  const tampered = sealed.slice(0, -2) + (sealed.endsWith("A") ? "BB" : "AA");
  expect(unseal(key, tampered)).toBeNull();
  expect(unseal(key, "short")).toBeNull();
});

test("argon2id hashes verify, wrong passwords fail, other formats fail", async () => {
  const hash = await hashPassword("correct horse battery");
  expect(hash.startsWith("$argon2id$v=19$m=19456,t=2,p=1$")).toBe(true);
  expect(await verifyPassword(hash, "correct horse battery")).toBe(true);
  expect(await verifyPassword(hash, "wrong")).toBe(false);
  expect(await verifyPassword("$2b$10$abcdefghijklmnopqrstuv", "x")).toBe(false);
  expect(needsRehash(hash)).toBe(false);
  expect(needsRehash("$argon2id$v=19$m=4096,t=1,p=1$c2FsdHNhbHQ$aGFzaGhhc2g")).toBe(true);
  expect(needsRehash("scrypt$abc")).toBe(true);
});

describe("safeNext keeps redirects on the app", () => {
  const core = createCore({ url: "https://app.test", secret: "x".repeat(32), db: bunSql({} as never), methods: [] });
  const cases: [string | null, string][] = [
    ["/settings", "/settings"],
    ["/a?b=1#c", "/a?b=1#c"],
    ["https://app.test/x?y=1", "/x?y=1"],
    [null, "/home"],
    ["//evil.com", "/home"],
    ["/\\evil.com", "/home"],
    ["/\t/evil.com", "/home"],
    ["https://evil.com/", "/home"],
    ["javascript:alert(1)", "/home"],
    ["evil.com", "/home"],
  ];
  for (const [input, expected] of cases) test(String(input), () => expect(safeNext(core, input, "/home")).toBe(expected));
});

test("allowlist matches exact e-mails and @domains", async () => {
  const access = allowlist("me@kaarel.dev, @sunly.ee") as (email: string) => boolean;
  expect(access("me@kaarel.dev")).toBe(true);
  expect(access("anyone@sunly.ee")).toBe(true);
  expect(access("me@evil.dev")).toBe(false);
  expect(access("x@notsunly.ee")).toBe(false);
});

test("config errors are clear", () => {
  expect(() => createCore({ url: "https://a.test", secret: "short", db: bunSql({} as never), methods: [] })).toThrow(/at least 32/);
  expect(() => createCore({ url: "nope", secret: "x".repeat(32), db: bunSql({} as never), methods: [] })).toThrow(/not a valid URL/);
  expect(() => createCore({ url: "https://a.test", secret: "x".repeat(32), db: bunSql({} as never), methods: [], schema: "bad;drop" })).toThrow(/schema/);
});
