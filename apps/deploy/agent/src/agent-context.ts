import {
  chmod,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import type { AgentConfigFile } from "~/features/databases/agent-protocol";

import type { RunPipe, RunProcess } from "./run-process";
import { appendFromUrl, putFile } from "./presigned-files";
import { runPipe, runProcess } from "./run-process";

export interface AgentFiles {
  read: (path: string) => Promise<string | null>;
  // Writes atomically with the given mode.
  write: (path: string, content: string, mode: number) => Promise<void>;
  remove: (path: string) => Promise<void>;
  // The path with every symlink resolved. Null when it does not exist.
  realPath: (path: string) => Promise<string | null>;
  // Every symlink below the directory. It does not follow them.
  symlinks: (dir: string) => Promise<string[]>;
}

export interface NetworkAddress {
  address: string;
  family: "IPv4" | "IPv6";
  internal: boolean;
}

// Everything a command handler touches outside the process. Tests pass fakes.
export interface AgentContext {
  run: RunProcess;
  runPipe: RunPipe;
  putFile: typeof putFile;
  appendFromUrl: typeof appendFromUrl;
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
  realPath: async (path) => {
    try {
      return await realpath(path);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "ENOTDIR") return null;
      throw error;
    }
  },
  // Walks by hand: Bun's recursive readdir follows symlinks, so it would leave the directory.
  symlinks: async (dir) => {
    const found: string[] = [];
    const pending = [dir];
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      for (const entry of await readdir(next, { withFileTypes: true })) {
        const path = join(next, entry.name);
        if (entry.isSymbolicLink()) found.push(path);
        else if (entry.isDirectory()) pending.push(path);
      }
    }
    return found;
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
    runPipe,
    putFile,
    appendFromUrl,
    files: nodeFiles,
    config,
    now: () => new Date(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    addresses: systemAddresses,
    log: (message) => console.log(`[dokkr-agent] ${message}`),
  };
}
