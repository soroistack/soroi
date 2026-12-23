import { createCipheriv, createDecipheriv, createHmac, createSecretKey, randomBytes } from "node:crypto";
import type { KeyObject } from "node:crypto";

// Encryption at rest for the Soroi apps. The format, the setting and the switch steps are in
// docs/plans/encryption-at-rest.md.

declare const stored: unique symbol;

/** A value as the database holds it, sealed or still plain. The type is opaque, so code must open it before use. */
export type Stored<T> = { readonly [stored]: T };

interface Key {
  header: string;
  secret: KeyObject;
}

export interface Keys {
  /** The name of the setting, for error messages. */
  setting: string;
  /** Null writes plain text. */
  write: Key | null;
  /** By header. */
  read: Map<string, Key>;
}

export class SealError extends Error {
  override name = "SealError";
}

const MARK = "enc:v1:";
/** What a sealed value starts with, as a regular expression that JavaScript and Postgres read alike. */
export const HEADER_PATTERN = "^enc:v1:[0-9a-f]{8}:";
const HEADER = new RegExp(HEADER_PATTERN);
/** Every sealed value starts with a header of this length: the mark, the key id and a colon. */
export const HEADER_LENGTH = 16;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

function parseKey(setting: string, value: string): Key {
  const bytes = Buffer.from(value, "base64");
  if (bytes.length !== 32 || bytes.toString("base64") !== value) {
    throw new SealError(`${setting} has a key that is not 32 bytes in base64. Make one with: openssl rand -base64 32`);
  }
  const id = createHmac("sha256", bytes).update("soroi key id").digest("hex").slice(0, 8);
  return { header: `${MARK}${id}:`, secret: createSecretKey(bytes) };
}

/**
 * Reads the keys of one app: "<key>,<older key>". The first key writes, every key reads. "plain,<key>" writes
 * plain text, for the switch and the undo. Without a key only development and tests start.
 */
export function keysFromEnv(env: Record<string, string | undefined>, setting: string): Keys {
  const parts = (env[setting] ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const plain = parts[0] === "plain";
  const list = (plain ? parts.slice(1) : parts).map((part) => parseKey(setting, part));
  if (list.length === 0 && env.APP_ENV !== "development" && env.APP_ENV !== "test") {
    throw new SealError(`${setting} is not set. The app does not start without a key, because it would store plain text. Make one with: openssl rand -base64 32`);
  }
  return {
    setting,
    write: plain ? null : (list[0] ?? null),
    read: new Map(list.map((key) => [key.header, key])),
  };
}

/** Throws when the database holds values of a key that is not in the setting. */
export function checkHeaders(keys: Keys, headers: string[]) {
  const unknown = headers.filter((header) => !keys.read.has(header));
  if (unknown.length > 0) {
    throw new SealError(
      `${keys.setting} misses a key that the database uses (key id ${unknown.map((header) => header.slice(MARK.length, -1)).join(", ")}).`,
    );
  }
}

// Postgres takes a UUID in any case and gives it back in lower case, so the case of the id does not count.
const aad = (key: Key, column: string, id: string) => Buffer.from(`${key.header}${column}:${id.toLowerCase()}`);

function encrypt(key: Key, column: string, id: string, plain: Buffer) {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key.secret, nonce, { authTagLength: TAG_BYTES });
  cipher.setAAD(aad(key, column, id));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]);
}

function decrypt(keys: Keys, header: string, column: string, id: string, sealed: Buffer) {
  const key = keys.read.get(header);
  if (!key) throw new SealError(`No key in ${keys.setting} opens ${column} of ${id} (${header}).`);
  try {
    const nonce = sealed.subarray(0, NONCE_BYTES);
    const decipher = createDecipheriv("aes-256-gcm", key.secret, nonce, { authTagLength: TAG_BYTES });
    decipher.setAAD(aad(key, column, id));
    decipher.setAuthTag(sealed.subarray(NONCE_BYTES, NONCE_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(sealed.subarray(NONCE_BYTES + TAG_BYTES)), decipher.final()]);
  } catch {
    throw new SealError(`${column} of ${id} was changed or damaged.`);
  }
}

// With "plain" a value that looks sealed is sealed anyway. Else a title typed as "enc:v1:…" could not be read back.
const writeKey = (keys: Keys, looksSealed: boolean) =>
  keys.write ?? (looksSealed ? ([...keys.read.values()][0] ?? null) : null);

// Postgres refuses these two in text and jsonb. Sealed they would get in, and the undo would fail on them.
const storable = (value: string) => value.replace(/[\0\p{Surrogate}]/gu, "");

export function isSealed(value: Stored<unknown>) {
  if (Buffer.isBuffer(value)) return HEADER.test(value.subarray(0, HEADER_LENGTH).toString("latin1"));
  return typeof value === "string" && HEADER.test(value);
}

/** `column` is the full name, like "notes.page.title". An empty text stays empty. */
export function sealText(keys: Keys, column: string, id: string, plain: string): Stored<string> {
  const key = writeKey(keys, HEADER.test(plain));
  if (!key || plain === "") return plain as unknown as Stored<string>;
  const sealed = encrypt(key, column, id, Buffer.from(storable(plain)));
  return (key.header + sealed.toString("base64url")) as unknown as Stored<string>;
}

export function openText(keys: Keys, column: string, id: string, value: Stored<string>): string {
  const text = value as unknown as string;
  if (!HEADER.test(text)) return text;
  const sealed = Buffer.from(text.slice(HEADER_LENGTH), "base64url");
  return decrypt(keys, text.slice(0, HEADER_LENGTH), column, id, sealed).toString();
}

/** For a jsonb column. A sealed value is a JSON string there, a plain one an object. */
export function sealJson<T extends object>(keys: Keys, column: string, id: string, plain: T): Stored<T> {
  if (!keys.write) return plain as unknown as Stored<T>;
  const json = JSON.stringify(plain, (_, value: unknown) => (typeof value === "string" ? storable(value) : value));
  return sealText(keys, column, id, json) as unknown as Stored<T>;
}

export function openJson<T extends object>(keys: Keys, column: string, id: string, value: Stored<T>): T {
  if (typeof value !== "string") return value as unknown as T;
  return JSON.parse(openText(keys, column, id, value as unknown as Stored<string>)) as T;
}

export function sealBytes(keys: Keys, column: string, id: string, plain: Buffer): Stored<Buffer> {
  const key = writeKey(keys, isSealed(plain as unknown as Stored<Buffer>));
  if (!key) return plain as unknown as Stored<Buffer>;
  return Buffer.concat([Buffer.from(key.header), encrypt(key, column, id, plain)]) as unknown as Stored<Buffer>;
}

export function openBytes(keys: Keys, column: string, id: string, value: Stored<Buffer>): Buffer {
  const bytes = value as unknown as Buffer;
  if (!isSealed(value)) return bytes;
  const header = bytes.subarray(0, HEADER_LENGTH).toString("latin1");
  return decrypt(keys, header, column, id, bytes.subarray(HEADER_LENGTH));
}
