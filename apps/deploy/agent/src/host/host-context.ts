import { mkdir, mkdtemp } from "node:fs/promises";
import { cpus, totalmem } from "node:os";
import { join } from "node:path";
import type { DeploymentLogRequest } from "~/features/apps/host-protocol";
import { BUILDS_DIR } from "~/features/apps/engine/host-runtime";

import type { AgentFiles } from "../agent-context";
import type { RunProcess } from "../run-process";
import type { Lock } from "./host-state";
import { nodeFiles } from "../agent-context";
import { runProcess } from "../run-process";

// Everything a host command touches outside the process. Tests pass fakes.
export interface HostContext {
  run: RunProcess;
  files: AgentFiles;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  log: (message: string) => void;
  // Creates an empty private directory for one build.
  makeTempDir: () => Promise<string>;
  // GET without following redirects. Null when the connection fails.
  httpStatus: (url: string, timeoutMs: number) => Promise<number | null>;
  postLog: (body: DeploymentLogRequest) => Promise<void>;
  // Calls `fn` after `ms` once. Returns a cancel function.
  schedule: (fn: () => void, ms: number) => () => void;
  resources: () => { memoryBytes: number; cpus: number };
  // The program git runs as GIT_ASKPASS: this agent binary.
  askpassPath: string;
}

// One per agent. The lock serializes every change to the host state and Caddy.
export interface HostRuntime {
  ctx: HostContext;
  lock: Lock;
}

async function httpStatus(url: string, timeoutMs: number) {
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    await response.body?.cancel();
    return response.status;
  } catch {
    return null;
  }
}

export function createHostContext(input: {
  postLog: HostContext["postLog"];
}): HostContext {
  return {
    run: runProcess,
    files: nodeFiles,
    now: () => new Date(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: (message) => console.log(`[orbit-agent] ${message}`),
    makeTempDir: async () => {
      await mkdir(BUILDS_DIR, { recursive: true, mode: 0o700 });
      return mkdtemp(join(BUILDS_DIR, "b-"));
    },
    httpStatus,
    postLog: input.postLog,
    schedule: (fn, ms) => {
      const timer = setTimeout(fn, ms);
      return () => clearTimeout(timer);
    },
    resources: () => ({ memoryBytes: totalmem(), cpus: cpus().length }),
    askpassPath: process.execPath,
  };
}
