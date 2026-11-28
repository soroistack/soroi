import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { AGENT_BINARY_PATH } from "~/features/databases/engines/postgres/cloud-init";

import type { DokkrClient } from "./dokkr-client";

export function sha256Hex(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function fileSha256(path: string) {
  try {
    return sha256Hex(await readFile(path));
  } catch {
    return null;
  }
}

export async function installBinary(
  bytes: Uint8Array,
  target = AGENT_BINARY_PATH,
) {
  const temp = `${target}.new`;
  await writeFile(temp, bytes, { mode: 0o755 });
  await rename(temp, target);
}

// Downloads the binary Dokkr serves, checks it against the sha256 from the poll answer, and swaps it in.
// The caller exits afterwards, and systemd starts the new binary.
export async function selfUpdate(
  client: Pick<DokkrClient, "binary">,
  update: { sha256: string; path: string },
  install: (bytes: Uint8Array) => Promise<void> = installBinary,
) {
  const { bytes } = await client.binary(update.path);
  const actual = sha256Hex(bytes);
  if (actual !== update.sha256) {
    throw new Error(
      `Downloaded agent has sha256 ${actual}, expected ${update.sha256}.`,
    );
  }
  await install(bytes);
}
