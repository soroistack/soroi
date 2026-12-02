import { createHash } from "node:crypto";
import { createReadStream, openAsBlob } from "node:fs";
import { mkdir, mkdtemp, open, opendir, stat } from "node:fs/promises";
import { cpus, totalmem } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import type {
  DeploymentLogRequest,
  MoveFileKind,
} from "~/features/apps/host-protocol";
import { BUILDS_DIR } from "~/features/apps/engine/host-runtime";

import type { AgentFiles } from "../agent-context";
import type { RunPipe, RunProcess } from "../run-process";
import type { AppLogShipper } from "./app-log-shipper";
import type { Lock } from "./host-state";
import { nodeFiles } from "../agent-context";
import { runPipe, runProcess } from "../run-process";

// Everything a host command touches outside the process. Tests pass fakes.
export interface HostContext {
  run: RunProcess;
  runPipe: RunPipe;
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
  // SQLite databases below a folder, by their file header. Paths are relative. Symlinks are not followed.
  findSqliteFiles: (dir: string) => Promise<SqliteFile[]>;
}

export interface SqliteFile {
  path: string;
  sizeBytes: number;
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

// Object-locked buckets require Content-MD5 on every upload. The file is read twice, as a stream:
// once for the hash, once for the body. A multi-GB archive never sits in memory.
async function putFile(url: string, path: string) {
  const sizeBytes = (await stat(path)).size;
  const hash = createHash("md5");
  await pipeline(createReadStream(path), hash);
  const md5 = hash.digest("base64");
  try {
    const response = await fetch(url, {
      method: "PUT",
      // A file-backed Blob: Bun streams it from disk.
      body: await openAsBlob(path),
      headers: { "Content-MD5": md5, "Content-Length": String(sizeBytes) },
      signal: AbortSignal.timeout(2 * 60 * 60_000),
    });
    await response.body?.cancel();
    return { status: response.status, sizeBytes };
  } catch {
    return { status: null, sizeBytes };
  }
}

const SQLITE_HEADER = Buffer.from("SQLite format 3\0", "latin1");

async function hasSqliteHeader(path: string) {
  const file = await open(path, "r");
  try {
    const head = Buffer.alloc(SQLITE_HEADER.length);
    const { bytesRead } = await file.read(head, 0, head.length, 0);
    return bytesRead === head.length && head.equals(SQLITE_HEADER);
  } finally {
    await file.close();
  }
}

// Reads 16 bytes of each file. A folder of git objects takes a few seconds.
export async function findSqliteFiles(root: string): Promise<SqliteFile[]> {
  const found: SqliteFile[] = [];
  const walk = async (relative: string) => {
    const dir = await opendir(relative === "" ? root : join(root, relative));
    for await (const entry of dir) {
      const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
      if (entry.isDirectory()) {
        await walk(path);
      } else if (entry.isFile()) {
        const full = join(root, path);
        const info = await stat(full);
        // A SQLite header is 100 bytes. An empty file is a database nobody wrote yet.
        if (
          info.size >= 100 &&
          (await hasSqliteHeader(full).catch(() => false))
        ) {
          found.push({ path, sizeBytes: info.size });
        }
      }
    }
  };
  await walk("");
  return found;
}

export function createHostContext(input: {
  postLog: HostContext["postLog"];
  moveFiles: MoveFileTransfer;
}): HostContext {
  return {
    run: runProcess,
    runPipe,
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
    findSqliteFiles,
  };
}
