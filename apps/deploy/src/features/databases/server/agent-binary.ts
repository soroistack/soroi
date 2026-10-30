import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";

export interface AgentBinary {
  path: string;
  sha256: string;
  size: number;
}

let cached: { mtimeMs: number; size: number; binary: AgentBinary } | null =
  null;

// The compiled agent and its sha256, re-hashed only when the file changes. Null when it is not built.
export async function readAgentBinary(
  path: string,
): Promise<AgentBinary | null> {
  const absolute = resolve(path);
  let info;
  try {
    info = await stat(absolute);
  } catch {
    return null;
  }
  if (
    cached?.binary.path === absolute &&
    cached.mtimeMs === info.mtimeMs &&
    cached.size === info.size
  ) {
    return cached.binary;
  }
  const bytes = await readFile(absolute);
  const binary = {
    path: absolute,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    size: bytes.length,
  };
  cached = { mtimeMs: info.mtimeMs, size: info.size, binary };
  return binary;
}

export async function agentBinaryFromEnv() {
  const { env } = await import("~/platform/env");
  return readAgentBinary(env.AGENT_BINARY_PATH);
}
