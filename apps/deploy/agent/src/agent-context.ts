import {
  chmod,
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { dirname } from "node:path";
import type { AgentConfigFile } from "~/features/databases/agent-protocol";

import type { RunProcess } from "./run-process";
import { runProcess } from "./run-process";

export interface AgentFiles {
  read: (path: string) => Promise<string | null>;
  // Writes atomically with the given mode.
  write: (path: string, content: string, mode: number) => Promise<void>;
  remove: (path: string) => Promise<void>;
}

export interface NetworkAddress {
  address: string;
  family: "IPv4" | "IPv6";
  internal: boolean;
}

// Everything a command handler touches outside the process. Tests pass fakes.
export interface AgentContext {
  run: RunProcess;
  files: AgentFiles;
  config: AgentConfigFile;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  addresses: () => NetworkAddress[];
  log: (message: string) => void;
}

export const nodeFiles: AgentFiles = {
  read: async (path) => {
    try {
      return await readFile(path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  },
  write: async (path, content, mode) => {
    await mkdir(dirname(path), { recursive: true });
    const temp = `${path}.tmp`;
    await writeFile(temp, content, { mode });
    await chmod(temp, mode);
    await rename(temp, path);
  },
  remove: async (path) => {
    await rm(path, { force: true, recursive: true });
  },
};

export function systemAddresses(): NetworkAddress[] {
  return Object.values(networkInterfaces()).flatMap((entries) =>
    (entries ?? []).map((entry) => ({
      address: entry.address,
      family: entry.family === "IPv6" ? ("IPv6" as const) : ("IPv4" as const),
      internal: entry.internal,
    })),
  );
}

export async function fileExists(path: string) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

export function createSystemContext(config: AgentConfigFile): AgentContext {
  return {
    run: runProcess,
    files: nodeFiles,
    config,
    now: () => new Date(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    addresses: systemAddresses,
    log: (message) => console.log(`[orbit-agent] ${message}`),
  };
}
