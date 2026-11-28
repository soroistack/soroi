import * as nodeCrypto from "node:crypto";
import { AuthConfigError } from "./errors.js";

// OWASP minimum for argon2id: 19 MiB memory, 2 passes, 1 lane.
const MEMORY_KIB = 19456;
const PASSES = 2;
const PARALLELISM = 1;
const TAG_LENGTH = 32;

type Argon2 = (
  algorithm: "argon2id",
  params: {
    message: string | Buffer;
    nonce: Buffer;
    parallelism: number;
    tagLength: number;
    memory: number;
    passes: number;
  },
  callback: (error: Error | null, key: Buffer) => void,
) => void;

const bun = (globalThis as { Bun?: typeof Bun }).Bun;
const nodeArgon2 = (nodeCrypto as unknown as { argon2?: Argon2 }).argon2;

export type HashRuntime = "bun" | "node" | null;

export const hashRuntime: HashRuntime = bun?.password ? "bun" : nodeArgon2 ? "node" : null;

export function assertHashRuntime(): void {
  if (!hashRuntime) {
    throw new AuthConfigError(
      `password hashing needs Bun or Node 24.7+ (argon2id is built in there). This is Node ${process.versions.node}.`,
    );
  }
}

function nodeArgon2Raw(password: string, salt: Buffer, memory: number, passes: number, parallelism: number, tagLength: number) {
  return new Promise<Buffer>((resolve, reject) =>
    nodeArgon2!(
      "argon2id",
      { message: password, nonce: salt, parallelism, tagLength, memory, passes },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}

const b64 = (buffer: Buffer) => buffer.toString("base64").replace(/=+$/, "");

export async function hashPassword(password: string): Promise<string> {
  assertHashRuntime();
  if (hashRuntime === "bun") {
    return bun!.password.hash(password, { algorithm: "argon2id", memoryCost: MEMORY_KIB, timeCost: PASSES });
  }
  const salt = nodeCrypto.randomBytes(16);
  const key = await nodeArgon2Raw(password, salt, MEMORY_KIB, PASSES, PARALLELISM, TAG_LENGTH);
  return `$argon2id$v=19$m=${MEMORY_KIB},t=${PASSES},p=${PARALLELISM}$${b64(salt)}$${b64(key)}`;
}

type Phc = { memory: number; passes: number; parallelism: number; salt: Buffer; key: Buffer };

function parsePhc(hash: string): Phc | null {
  const match = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(hash);
  if (!match) return null;
  return {
    memory: Number(match[1]),
    passes: Number(match[2]),
    parallelism: Number(match[3]),
    salt: Buffer.from(match[4]!, "base64"),
    key: Buffer.from(match[5]!, "base64"),
  };
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  if (!hash.startsWith("$argon2")) return false;
  assertHashRuntime();
  if (hashRuntime === "bun") {
    try {
      return await bun!.password.verify(password, hash);
    } catch {
      return false;
    }
  }
  const phc = parsePhc(hash);
  if (!phc) return false;
  const key = await nodeArgon2Raw(password, phc.salt, phc.memory, phc.passes, phc.parallelism, phc.key.length);
  return key.length === phc.key.length && nodeCrypto.timingSafeEqual(key, phc.key);
}

export function needsRehash(hash: string): boolean {
  const phc = parsePhc(hash);
  return !phc || phc.memory < MEMORY_KIB || phc.passes < PASSES;
}

let dummyHash: Promise<string> | null = null;

/** Runs a full verify for unknown e-mails, so the response time does not show whether an account exists. */
export async function burnVerifyTime(password: string): Promise<void> {
  dummyHash ??= hashPassword("not-a-real-password");
  await verifyPassword(await dummyHash, password);
}
