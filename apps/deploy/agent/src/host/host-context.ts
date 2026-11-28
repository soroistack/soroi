import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { cpus, totalmem } from "node:os";
import { join } from "node:path";
import type {
  DeploymentLogRequest,
  MoveFileKind,
} from "~/features/apps/host-protocol";
import { BUILDS_DIR } from "~/features/apps/engine/host-runtime";

import type { AgentFiles } from "../agent-context";
import type { RunProcess } from "../run-process";
import type { AppLogShipper } from "./app-log-shipper";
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
  // PUTs a file to a presigned URL with its Content-MD5. Null status when the connection fails.
  putFile: (
    url: string,
    path: string,
  ) => Promise<{ status: number | null; sizeBytes: number }>;
  // Streams a file of an app move to Dokkr's relay, or from it. Null status when the connection fails.
  moveFiles: MoveFileTransfer;
}

export interface MoveFileTransfer {
  send: (input: MoveFileRequest) => Promise<MoveFileResult>;
  fetch: (input: MoveFileRequest) => Promise<MoveFileResult>;
}

export interface MoveFileRequest {
  moveId: string;
  kind: MoveFileKind;
  path: string;
  transferToken: string;
}

export interface MoveFileResult {
  status: number | null;
  sizeBytes: number;
}

// One per agent. The lock serializes every change to the host state and Caddy.
export interface HostRuntime {
  ctx: HostContext;
  lock: Lock;
  // Absent in tests that do not care about app logs.
  logs?: Pick<AppLogShipper, "expectStop" | "drain">;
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

// Object-locked buckets require Content-MD5 on every upload.
async function putFile(url: string, path: string) {
  const body = await readFile(path);
  const md5 = createHash("md5").update(body).digest("base64");
  try {
    const response = await fetch(url, {
      method: "PUT",
      body,
      headers: { "Content-MD5": md5, "Content-Length": String(body.length) },
      signal: AbortSignal.timeout(30 * 60_000),
    });
    await response.body?.cancel();
    return { status: response.status, sizeBytes: body.length };
  } catch {
    return { status: null, sizeBytes: body.length };
  }
}

export function createHostContext(input: {
  postLog: HostContext["postLog"];
  moveFiles: MoveFileTransfer;
}): HostContext {
  return {
    run: runProcess,
    files: nodeFiles,
    now: () => new Date(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: (message) => console.log(`[dokkr-agent] ${message}`),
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
    putFile,
    moveFiles: input.moveFiles,
  };
}
