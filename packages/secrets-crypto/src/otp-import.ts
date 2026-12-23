import { gcm } from "@noble/ciphers/aes.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { fromUtf8, utf8 } from "./encoding";
import { otpLink, parseOtp, type OtpAlgorithm } from "./totp";

// Reads 2FA codes from other apps: Google Authenticator (`otpauth-migration://` QR codes),
// 1Password (.1pux, .csv), Bitwarden (.json, .csv), Aegis (.json, also encrypted) and plain
// `otpauth://` lists. Only TOTP codes come out. HOTP and Steam codes are counted as skipped.

export interface ImportedCode {
  /** An `otpauth://totp/...` link, the value of a `totp` field. */
  otp: string;
  issuer: string;
  account: string;
  /** Login data, when the source is a password manager. */
  name?: string;
  username?: string;
  password?: string;
  urls?: string[];
}

/** Google Authenticator splits a long export into several QR codes. This is one of them. */
export interface ExportPart {
  id: number;
  index: number;
  size: number;
}

export interface ImportResult {
  codes: ImportedCode[];
  skipped: number;
  part?: ExportPart;
}

/** How many QR codes of the scanned exports were read, or null when none is missing. */
export function missingParts(parts: ExportPart[]) {
  const exports = new Map(parts.map((part) => [part.id, part.size]));
  const read = new Set(parts.map((part) => `${part.id}:${part.index}`)).size;
  const total = [...exports.values()].reduce((sum, size) => sum + size, 0);
  return read < total ? { read, total } : null;
}

export class PasswordNeeded extends Error {
  constructor() {
    super("This export is encrypted. Enter its password.");
  }
}

function fromBase64(text: string) {
  const clean = text.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(clean);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function fromHex(text: string) {
  const out = new Uint8Array(text.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(text.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function fromLink(link: string, extra: Partial<ImportedCode> = {}) {
  const params = parseOtp(link);
  if (!params) return null;
  const issuer = params.issuer || extra.name || "";
  const account = params.account || extra.username || "";
  return {
    ...extra,
    otp: otpLink({ ...params, issuer, account }),
    issuer,
    account,
  } satisfies ImportedCode;
}

// Protocol Buffers, only what MigrationPayload uses: varints and length-delimited fields.
function* protoFields(bytes: Uint8Array) {
  let at = 0;
  const varint = () => {
    let value = 0;
    let scale = 1;
    for (;;) {
      const byte = bytes[at++];
      if (byte === undefined) throw new Error("The QR code data is cut off.");
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) return value;
      scale *= 128;
    }
  };
  while (at < bytes.length) {
    const key = varint();
    const field = Math.floor(key / 8);
    const wire = key & 7;
    if (wire === 0) {
      yield { field, number: varint(), bytes: new Uint8Array() };
    } else if (wire === 2) {
      const length = varint();
      yield { field, number: 0, bytes: bytes.subarray(at, at + length) };
      at += length;
    } else if (wire === 1) {
      at += 8;
    } else if (wire === 5) {
      at += 4;
    } else {
      throw new Error("The QR code data is not a Google Authenticator export.");
    }
  }
}

const MIGRATION_ALGORITHMS: Record<number, OtpAlgorithm> = {
  0: "SHA1",
  1: "SHA1",
  2: "SHA256",
  3: "SHA512",
};

/** One `otpauth-migration://offline?data=...` link from a Google Authenticator export QR code. */
export function parseMigrationLink(link: string): ImportResult {
  const match = /^otpauth-migration:\/\/offline\?(?:.*&)?data=([^&#]+)/i.exec(
    link.trim(),
  );
  if (!match) throw new Error("This is not a Google Authenticator export link.");
  const payload = fromBase64(decodeURIComponent(match[1]!));
  const part: ExportPart = { id: 0, index: 0, size: 1 };
  const result: ImportResult = { codes: [], skipped: 0, part };
  for (const entry of protoFields(payload)) {
    if (entry.field === 3) part.size = entry.number;
    else if (entry.field === 4) part.index = entry.number;
    else if (entry.field === 5) part.id = entry.number;
    if (entry.field !== 1) continue;
    let secret = new Uint8Array();
    let name = "";
    let issuer = "";
    let algorithm = 1;
    let digits = 1;
    let type = 2;
    for (const { field, bytes, number } of protoFields(entry.bytes)) {
      if (field === 1) secret = Uint8Array.from(bytes);
      else if (field === 2) name = fromUtf8(bytes);
      else if (field === 3) issuer = fromUtf8(bytes);
      else if (field === 4) algorithm = number;
      else if (field === 5) digits = number;
      else if (field === 6) type = number;
    }
    const algo = MIGRATION_ALGORITHMS[algorithm];
    if (type !== 2 || !algo || secret.length === 0) {
      result.skipped++;
      continue;
    }
    // Google Authenticator keeps "Issuer:account" in the name when the issuer field is empty.
    const colon = name.indexOf(":");
    if (!issuer && colon >= 0) issuer = name.slice(0, colon).trim();
    const account = colon >= 0 ? name.slice(colon + 1).trim() : name.trim();
    const params = {
      secret,
      algorithm: algo,
      digits: digits === 2 ? 8 : 6,
      period: 30,
      issuer,
      account,
    };
    result.codes.push({ otp: otpLink(params), issuer, account });
  }
  return result;
}

function splitCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value.trim()));
}

function fromCsv(text: string): ImportResult | null {
  const [header, ...rows] = splitCsv(text.replace(/^﻿/, ""));
  if (!header) return null;
  const names = header.map((name) => name.trim().toLowerCase());
  const column = (...options: string[]) =>
    names.findIndex((name) => options.includes(name));
  const otp = column("login_totp", "otpauth", "one-time password", "totp");
  if (otp < 0) return null;
  const title = column("name", "title");
  const user = column("login_username", "username");
  const pass = column("login_password", "password");
  const url = column("login_uri", "url", "website");
  const result: ImportResult = { codes: [], skipped: 0 };
  for (const row of rows) {
    const value = row[otp]?.trim();
    if (!value) continue;
    const cell = (index: number) => (index >= 0 ? (row[index] ?? "").trim() : "");
    const urls = cell(url)
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    const code = fromLink(value, {
      name: cell(title),
      username: cell(user),
      password: cell(pass),
      urls,
    });
    if (code) result.codes.push(code);
    else result.skipped++;
  }
  return result;
}

interface BitwardenItem {
  type?: number;
  name?: string;
  login?: {
    username?: string | null;
    password?: string | null;
    totp?: string | null;
    uris?: { uri?: string | null }[] | null;
  } | null;
}

function fromBitwarden(json: { encrypted?: boolean; items?: BitwardenItem[] }) {
  if (json.encrypted) {
    throw new Error(
      "Bitwarden encrypted exports cannot be read. Export as .json (not encrypted).",
    );
  }
  const result: ImportResult = { codes: [], skipped: 0 };
  for (const item of json.items ?? []) {
    const totp = item.login?.totp?.trim();
    if (!totp) continue;
    const code = fromLink(totp, {
      name: item.name ?? "",
      username: item.login?.username ?? "",
      password: item.login?.password ?? "",
      urls: (item.login?.uris ?? [])
        .map((entry) => entry.uri ?? "")
        .filter(Boolean),
    });
    if (code) result.codes.push(code);
    else result.skipped++;
  }
  return result;
}

interface AegisEntry {
  type?: string;
  name?: string;
  issuer?: string;
  info?: { secret?: string; algo?: string; digits?: number; period?: number };
}

interface AegisSlot {
  type: number;
  key: string;
  key_params: { nonce: string; tag: string };
  n: number;
  r: number;
  p: number;
  salt: string;
}

interface AegisFile {
  header?: {
    slots?: AegisSlot[] | null;
    params?: { nonce: string; tag: string } | null;
  };
  db: string | { entries?: AegisEntry[] };
}

const aesGcmOpen = (key: Uint8Array, nonce: string, data: Uint8Array, tag: string) => {
  const sealed = new Uint8Array(data.length + 16);
  sealed.set(data);
  sealed.set(fromHex(tag), data.length);
  return gcm(key, fromHex(nonce)).decrypt(sealed);
};

async function openAegis(file: AegisFile, password: string) {
  const slots = (file.header?.slots ?? []).filter((slot) => slot.type === 1);
  const params = file.header?.params;
  if (!params || typeof file.db !== "string" || slots.length === 0) {
    throw new Error("This Aegis export has no password slot.");
  }
  for (const slot of slots) {
    const key = await scryptAsync(utf8(password), fromHex(slot.salt), {
      N: slot.n,
      r: slot.r,
      p: slot.p,
      dkLen: 32,
    });
    let master: Uint8Array;
    try {
      master = aesGcmOpen(key, slot.key_params.nonce, fromHex(slot.key), slot.key_params.tag);
    } catch {
      continue;
    }
    const db = aesGcmOpen(master, params.nonce, fromBase64(file.db), params.tag);
    return JSON.parse(fromUtf8(db)) as { entries?: AegisEntry[] };
  }
  throw new Error("Wrong password for this Aegis export.");
}

async function fromAegis(file: AegisFile, password?: string) {
  let db = file.db;
  if (typeof db === "string") {
    if (!password) throw new PasswordNeeded();
    db = await openAegis(file, password);
  }
  const result: ImportResult = { codes: [], skipped: 0 };
  for (const entry of db.entries ?? []) {
    const secret = entry.info?.secret;
    const algorithm = (entry.info?.algo ?? "SHA1").toUpperCase();
    if (
      entry.type !== "totp" ||
      !secret ||
      !["SHA1", "SHA256", "SHA512"].includes(algorithm)
    ) {
      result.skipped++;
      continue;
    }
    const query = new URLSearchParams({
      secret,
      algorithm,
      digits: String(entry.info?.digits ?? 6),
      period: String(entry.info?.period ?? 30),
    });
    const code = fromLink(`otpauth://totp/x?${query}`);
    if (!code) {
      result.skipped++;
      continue;
    }
    const issuer = entry.issuer ?? "";
    const account = entry.name ?? "";
    const params = parseOtp(code.otp)!;
    result.codes.push({
      otp: otpLink({ ...params, issuer, account }),
      issuer,
      account,
    });
  }
  return result;
}

interface OnePasswordItem {
  overview?: { title?: string; url?: string; urls?: { url?: string }[] };
  details?: {
    loginFields?: { designation?: string; value?: string }[];
    sections?: { fields?: { value?: { totp?: string } }[] }[];
  };
}

interface OnePasswordExport {
  accounts?: { vaults?: { items?: OnePasswordItem[] }[] }[];
}

function from1Password(data: OnePasswordExport) {
  const result: ImportResult = { codes: [], skipped: 0 };
  for (const account of data.accounts ?? []) {
    for (const vault of account.vaults ?? []) {
      for (const item of vault.items ?? []) {
        const login = item.details?.loginFields ?? [];
        const field = (designation: string) =>
          login.find((entry) => entry.designation === designation)?.value ?? "";
        const urls = [
          item.overview?.url ?? "",
          ...(item.overview?.urls ?? []).map((entry) => entry.url ?? ""),
        ].filter((url, index, all) => url && all.indexOf(url) === index);
        for (const section of item.details?.sections ?? []) {
          for (const entry of section.fields ?? []) {
            const totp = entry.value?.totp?.trim();
            if (!totp) continue;
            const code = fromLink(totp, {
              name: item.overview?.title ?? "",
              username: field("username"),
              password: field("password"),
              urls,
            });
            if (code) result.codes.push(code);
            else result.skipped++;
          }
        }
      }
    }
  }
  return result;
}

async function inflateRaw(bytes: Uint8Array) {
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Reads one file from a zip archive (a .1pux is one). */
async function readZipEntry(zip: Uint8Array, wanted: string) {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = zip.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("This file is not a zip archive.");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = fromUtf8(zip.subarray(at + 46, at + 46 + nameLength));
    if (name === wanted) {
      const start =
        local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = zip.subarray(start, start + size);
      if (method === 0) return data;
      if (method === 8) return inflateRaw(data);
      throw new Error("This zip archive uses an unknown compression.");
    }
    at += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error(`The archive has no ${wanted}.`);
}

// The error of JSON.parse quotes the file, which holds keys and passwords. This one does not.
function parseJson(text: string) {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error("This JSON file is damaged.");
  }
}

function fromLines(text: string): ImportResult | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.some((line) => /^otpauth(-migration)?:\/\//i.test(line))) return null;
  const result: ImportResult = { codes: [], skipped: 0 };
  for (const line of lines) {
    if (/^otpauth-migration:\/\//i.test(line)) {
      const part = parseMigrationLink(line);
      result.codes.push(...part.codes);
      result.skipped += part.skipped;
    } else if (/^otpauth:\/\//i.test(line)) {
      const code = fromLink(line);
      if (code) result.codes.push(code);
      else result.skipped++;
    }
  }
  return result;
}

/** Reads an export file or pasted text from another authenticator or password manager. */
export async function importCodes(
  input: { name: string; bytes: Uint8Array } | string,
  password?: string,
): Promise<ImportResult> {
  let text: string;
  if (typeof input === "string") {
    text = input;
  } else if (input.name.toLowerCase().endsWith(".1pux")) {
    text = fromUtf8(await readZipEntry(input.bytes, "export.data"));
    return from1Password(parseJson(text) as OnePasswordExport);
  } else {
    text = fromUtf8(input.bytes);
  }
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    const json = parseJson(trimmed);
    if ("db" in json) return fromAegis(json as unknown as AegisFile, password);
    if ("items" in json) return fromBitwarden(json);
    if ("accounts" in json) return from1Password(json as OnePasswordExport);
    throw new Error("This JSON file is not a known export.");
  }
  const found = fromLines(trimmed) ?? fromCsv(trimmed);
  if (!found) {
    throw new Error(
      "No 2FA codes found. Use a Google Authenticator QR code, or an export from 1Password, Bitwarden or Aegis.",
    );
  }
  return found;
}
