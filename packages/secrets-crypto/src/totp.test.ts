import assert from "node:assert/strict";
import { test } from "node:test";
import { gcm } from "@noble/ciphers/aes.js";
import { scrypt } from "@noble/hashes/scrypt.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { utf8 } from "./encoding";
import {
  importCodes,
  missingParts,
  parseMigrationLink,
  PasswordNeeded,
} from "./otp-import";
import {
  currentOtp,
  normalizeOtp,
  otpCodeAt,
  parseOtp,
  toBase32,
} from "./totp";

const SHA1_KEY = toBase32(utf8("12345678901234567890"));
const SHA256_KEY = toBase32(utf8("12345678901234567890123456789012"));
const SHA512_KEY = toBase32(
  utf8("1234567890123456789012345678901234567890123456789012345678901234"),
);

test("RFC 6238 appendix B vectors", () => {
  const keys = { SHA1: SHA1_KEY, SHA256: SHA256_KEY, SHA512: SHA512_KEY };
  const cases = [
    [59, "94287082", "46119246", "90693936"],
    [1111111109, "07081804", "68084774", "25091201"],
    [1111111111, "14050471", "67062674", "99943326"],
    [1234567890, "89005924", "91819424", "93441116"],
    [2000000000, "69279037", "90698825", "38618901"],
    [20000000000, "65353130", "77737706", "47863826"],
  ] as const;
  for (const [time, ...codes] of cases) {
    for (const [index, algorithm] of (["SHA1", "SHA256", "SHA512"] as const).entries()) {
      const link = `otpauth://totp/x?secret=${keys[algorithm]}&digits=8&algorithm=${algorithm}`;
      assert.equal(otpCodeAt(parseOtp(link)!, time), codes[index], `${algorithm} at ${time}`);
    }
  }
});

test("other periods, digits and algorithm names", () => {
  const at = (query: string, time: number) =>
    otpCodeAt(parseOtp(`otpauth://totp/x?secret=${SHA1_KEY}&${query}`)!, time);
  // Step 1 of the RFC table covers seconds 30-59. With other periods it covers other seconds.
  assert.equal(at("digits=8&period=60", 60), "94287082");
  assert.equal(at("digits=8&period=60", 119), "94287082");
  assert.equal(at("digits=8&period=15", 29), "94287082");
  assert.equal(at("digits=7", 59), "4287082");
  assert.equal(
    currentOtp(`otpauth://totp/x?secret=${SHA1_KEY}&period=60`, 70_000)?.left,
    50,
  );
  const sha256 = (name: string) =>
    otpCodeAt(
      parseOtp(`otpauth://totp/x?secret=${SHA256_KEY}&digits=8&algorithm=${name}`)!,
      59,
    );
  assert.equal(sha256("SHA-256"), "46119246");
  assert.equal(sha256("HmacSHA256"), "46119246");
  assert.equal(parseOtp(`otpauth://totp/x?secret=${SHA1_KEY}&algorithm=MD5`), null);
});

test("bare keys, labels and bad values", () => {
  const bare = parseOtp(SHA1_KEY.toLowerCase().replace(/(.{4})/g, "$1 "));
  assert.ok(bare);
  assert.equal(otpCodeAt(bare, 59), "287082");
  const link = parseOtp(
    "otpauth://totp/GitHub:kaarel%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub",
  );
  assert.equal(link?.issuer, "GitHub");
  assert.equal(link?.account, "kaarel@example.com");
  assert.equal(parseOtp("otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP"), null);
  assert.equal(parseOtp("otpauth://totp/x?secret=JBSWY3DPEHPK3PXP&digits=4"), null);
  assert.equal(parseOtp("not a key!"), null);
  assert.equal(parseOtp(""), null);
});

test("current code and countdown", () => {
  const now = currentOtp(`otpauth://totp/x?secret=${SHA1_KEY}&digits=8`, 59_000);
  assert.deepEqual(now, { code: "94287082", left: 1, period: 30 });
});

test("normalize turns a bare key into a link with the item name", () => {
  const link = normalizeOtp("jbsw y3dp ehpk 3pxp", { issuer: "GitHub", account: "kaarel" });
  assert.equal(link, "otpauth://totp/GitHub%3Akaarel?secret=JBSWY3DPEHPK3PXP&issuer=GitHub");
  assert.equal(normalizeOtp("nope!"), null);
});

function varint(value: number) {
  const out: number[] = [];
  while (value >= 0x80) {
    out.push((value & 0x7f) | 0x80);
    value = Math.floor(value / 128);
  }
  out.push(value);
  return out;
}

const field = (number: number, bytes: Uint8Array | number[]) => [
  ...varint(number * 8 + 2),
  ...varint(bytes.length),
  ...bytes,
];
const intField = (number: number, value: number) => [...varint(number * 8), ...varint(value)];

function migrationLink(entries: number[][]) {
  const payload = Uint8Array.from([
    ...entries.flatMap((entry) => field(1, entry)),
    ...intField(2, 1),
    ...intField(3, 1),
  ]);
  const base64 = Buffer.from(payload).toString("base64");
  return `otpauth-migration://offline?data=${encodeURIComponent(base64)}`;
}

test("Google Authenticator export QR code", () => {
  const link = migrationLink([
    [
      ...field(1, utf8("12345678901234567890")),
      ...field(2, utf8("kaarel@example.com")),
      ...field(3, utf8("GitHub")),
      ...intField(4, 1),
      ...intField(5, 1),
      ...intField(6, 2),
    ],
    [
      ...field(1, utf8("12345678901234567890")),
      ...field(2, utf8("Example:me")),
      ...intField(4, 1),
      ...intField(5, 2),
      ...intField(6, 2),
    ],
    [...field(1, utf8("abc")), ...field(2, utf8("counter")), ...intField(6, 1)],
  ]);
  const result = parseMigrationLink(link);
  assert.equal(result.skipped, 1);
  assert.equal(result.codes.length, 2);
  const [github, example] = result.codes;
  assert.equal(github?.issuer, "GitHub");
  assert.equal(github?.account, "kaarel@example.com");
  assert.equal(otpCodeAt(parseOtp(github!.otp)!, 59), "287082");
  assert.equal(example?.issuer, "Example");
  assert.equal(example?.account, "me");
  assert.equal(otpCodeAt(parseOtp(example!.otp)!, 59), "94287082");
});

test("an export in several QR codes says which are missing", () => {
  const part = (index: number, id = 7) => ({ id, index, size: 3 });
  assert.deepEqual(missingParts([part(0), part(0)]), { read: 1, total: 3 });
  assert.equal(missingParts([part(2), part(0), part(1)]), null);
  assert.equal(missingParts([]), null);
  const link = `otpauth-migration://offline?data=${encodeURIComponent(
    Buffer.from([...intField(3, 3), ...intField(4, 1), ...intField(5, 7)]).toString("base64"),
  )}`;
  assert.deepEqual(parseMigrationLink(link).part, part(1));
});

test("a damaged file gives an error without its contents", async () => {
  await assert.rejects(importCodes('{"items": [JBSWY3DPEHPK3PXP'), (error: Error) => {
    assert.doesNotMatch(error.message, /JBSW/);
    return true;
  });
});

test("Bitwarden JSON and CSV", async () => {
  const json = JSON.stringify({
    encrypted: false,
    items: [
      {
        type: 1,
        name: "GitHub",
        login: {
          username: "kaarel",
          password: "pw",
          totp: "JBSWY3DPEHPK3PXP",
          uris: [{ uri: "https://github.com" }],
        },
      },
      { type: 1, name: "No code", login: { username: "x", totp: null } },
      { type: 1, name: "Steam", login: { totp: "steam://ABC" } },
    ],
  });
  const result = await importCodes({ name: "bitwarden.json", bytes: utf8(json) });
  assert.equal(result.codes.length, 1);
  assert.equal(result.skipped, 1);
  assert.deepEqual(
    { ...result.codes[0], otp: undefined },
    {
      otp: undefined,
      issuer: "GitHub",
      account: "kaarel",
      name: "GitHub",
      username: "kaarel",
      password: "pw",
      urls: ["https://github.com"],
    },
  );
  const csv =
    "folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\n" +
    ',,login,GitHub,"a, note",,0,https://github.com,kaarel,pw,JBSWY3DPEHPK3PXP\n';
  const fromCsv = await importCodes(csv);
  assert.equal(fromCsv.codes[0]?.username, "kaarel");
  assert.deepEqual(fromCsv.codes[0]?.urls, ["https://github.com"]);
});

test("1Password CSV and .1pux", async () => {
  const csv =
    "Title,Url,Username,Password,OTPAuth\n" +
    "GitHub,https://github.com,kaarel,pw,otpauth://totp/GitHub:kaarel?secret=JBSWY3DPEHPK3PXP\n";
  const result = await importCodes({ name: "1password.csv", bytes: utf8(csv) });
  assert.equal(result.codes[0]?.issuer, "GitHub");
  assert.equal(result.codes[0]?.password, "pw");

  const data = utf8(
    JSON.stringify({
      accounts: [
        {
          vaults: [
            {
              items: [
                {
                  overview: { title: "GitHub", url: "https://github.com" },
                  details: {
                    loginFields: [
                      { designation: "username", value: "kaarel" },
                      { designation: "password", value: "pw" },
                    ],
                    sections: [
                      { fields: [{ value: { totp: "JBSWY3DPEHPK3PXP" } }] },
                    ],
                  },
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  const zip = storedZip("export.data", data);
  const pux = await importCodes({ name: "export.1pux", bytes: zip });
  assert.equal(pux.codes.length, 1);
  assert.equal(pux.codes[0]?.name, "GitHub");
  assert.equal(pux.codes[0]?.username, "kaarel");
});

// A zip with one stored (uncompressed) file, enough for the reader.
function storedZip(name: string, data: Uint8Array) {
  const nameBytes = utf8(name);
  const local = new Uint8Array(30 + nameBytes.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint32(18, data.length, true);
  lv.setUint32(22, data.length, true);
  lv.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);
  const central = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint32(20, data.length, true);
  cv.setUint32(24, data.length, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint32(42, 0, true);
  central.set(nameBytes, 46);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, central.length, true);
  ev.setUint32(16, local.length + data.length, true);
  return Uint8Array.from([...local, ...data, ...central, ...end]);
}

test("Aegis plain and encrypted", async () => {
  const db = {
    version: 2,
    entries: [
      {
        type: "totp",
        name: "kaarel",
        issuer: "GitHub",
        info: { secret: "JBSWY3DPEHPK3PXP", algo: "SHA1", digits: 6, period: 30 },
      },
      { type: "hotp", name: "x", issuer: "y", info: { secret: "JBSWY3DPEHPK3PXP" } },
    ],
  };
  const plain = await importCodes(JSON.stringify({ version: 1, header: { slots: null, params: null }, db }));
  assert.equal(plain.codes.length, 1);
  assert.equal(plain.skipped, 1);
  assert.equal(plain.codes[0]?.issuer, "GitHub");

  const salt = new Uint8Array(32).fill(1);
  const slotKey = scrypt(utf8("hunter2"), salt, { N: 1024, r: 8, p: 1, dkLen: 32 });
  const master = new Uint8Array(32).fill(2);
  const keyNonce = new Uint8Array(12).fill(3);
  const dbNonce = new Uint8Array(12).fill(4);
  const sealedKey = gcm(slotKey, keyNonce).encrypt(master);
  const sealedDb = gcm(master, dbNonce).encrypt(utf8(JSON.stringify(db)));
  const file = JSON.stringify({
    version: 1,
    header: {
      slots: [
        {
          type: 1,
          key: bytesToHex(sealedKey.subarray(0, 32)),
          key_params: { nonce: bytesToHex(keyNonce), tag: bytesToHex(sealedKey.subarray(32)) },
          n: 1024,
          r: 8,
          p: 1,
          salt: bytesToHex(salt),
        },
      ],
      params: { nonce: bytesToHex(dbNonce), tag: bytesToHex(sealedDb.subarray(-16)) },
    },
    db: Buffer.from(sealedDb.subarray(0, -16)).toString("base64"),
  });
  await assert.rejects(importCodes(file), PasswordNeeded);
  await assert.rejects(importCodes(file, "wrong"), /Wrong password/);
  const opened = await importCodes(file, "hunter2");
  assert.equal(opened.codes[0]?.account, "kaarel");
});

test("plain otpauth lists", async () => {
  const result = await importCodes(
    "otpauth://totp/A:a?secret=JBSWY3DPEHPK3PXP\n\notpauth://hotp/B?secret=JBSWY3DPEHPK3PXP\n",
  );
  assert.equal(result.codes.length, 1);
  assert.equal(result.skipped, 1);
});
