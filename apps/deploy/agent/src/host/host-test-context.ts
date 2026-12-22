// A fake app server for host agent tests: records every program call, serves scripted output,
// keeps files in memory and never runs Docker.
import type { DeploymentLogRequest } from "~/features/apps/host-protocol";

import type { ProcessResult, RunOptions } from "../run-process";
import type {
  HostContext,
  HostRuntime,
  MoveFileRequest,
  SqliteFile,
} from "./host-context";
import { createLock } from "./host-state";

export interface HostCall {
  command: string;
  args: string[];
  input: string | undefined;
  env: Record<string, string> | undefined;
  line: string;
}

export function createHostTestContext(
  options: {
    // Output for a call, or undefined for an empty success. `emit` streams lines to onLine.
    respond?: (
      call: HostCall,
      emit: (line: string) => void,
    ) => Partial<ProcessResult> | undefined;
    files?: Record<string, string>;
    // Status codes the health check gets, in order. The last one repeats.
    health?: (number | null)[];
    postLog?: (body: DeploymentLogRequest) => Promise<void>;
    // Status codes uploads get, in order. The last one repeats.
    uploads?: (number | null)[];
    // Status codes of the move relay. Defaults to 200.
    moveStatus?: { send?: number | null; fetch?: number | null };
    // SQLite files per scanned folder.
    sqlite?: Record<string, SqliteFile[]>;
    // realPath answers null for paths this returns false for. Every path exists by default.
    exists?: (path: string) => boolean;
    // Symlinks: realPath answers the target.
    links?: Record<string, string>;
  } = {},
) {
  const calls: HostCall[] = [];
  const files = new Map(Object.entries(options.files ?? {}));
  const modes = new Map<string, number>();
  // Every file content ever written, so tests can check nothing secret was on disk.
  const written: { path: string; content: string; mode: number }[] = [];
  const removed: string[] = [];
  const logs: string[] = [];
  const posted: DeploymentLogRequest[] = [];
  const healthUrls: string[] = [];
  const uploaded: { url: string; path: string }[] = [];
  const moved: { direction: "send" | "fetch"; request: MoveFileRequest }[] = [];
  const uploadStatus = [...(options.uploads ?? [200])];
  const health = [...(options.health ?? [200])];
  let time = Date.parse("2026-10-30T12:00:00Z");
  let tempDirs = 0;

  const record = (call: HostCall, onLine?: (line: string) => void) => {
    calls.push(call);
    const response = options.respond?.(call, (line) => onLine?.(line));
    return { code: 0, stdout: "", stderr: "", ...response };
  };
  // Every pipe, with the secret its consumer got on fd 3.
  const pipes: {
    producer: HostCall;
    consumer: HostCall;
    secretFd3?: string;
  }[] = [];

  const ctx: HostContext = {
    run: (command: string, args: string[], runOptions: RunOptions = {}) =>
      Promise.resolve(
        record(
          {
            command,
            args,
            input: runOptions.input,
            env: runOptions.env,
            line: [command, ...args].join(" "),
          },
          runOptions.onLine,
        ),
      ),
    // Each side is recorded as its own call, so `respond` scripts both.
    runPipe: (producer, consumer) => {
      const call = (step: { command: string; args: string[] }) => ({
        command: step.command,
        args: step.args,
        input: undefined,
        env: undefined,
        line: [step.command, ...step.args].join(" "),
      });
      const first = call(producer);
      const second = call(consumer);
      pipes.push({
        producer: first,
        consumer: second,
        secretFd3: consumer.secretFd3,
      });
      return Promise.resolve({
        producer: record(first),
        consumer: record(second),
      });
    },
    files: {
      read: (path) => Promise.resolve(files.get(path) ?? null),
      write: (path, content, mode) => {
        files.set(path, content);
        modes.set(path, mode);
        written.push({ path, content, mode });
        return Promise.resolve();
      },
      remove: (path) => {
        removed.push(path);
        for (const key of [...files.keys()]) {
          if (key === path || key.startsWith(`${path}/`)) files.delete(key);
        }
        return Promise.resolve();
      },
      realPath: (path) =>
        Promise.resolve(
          options.exists && !options.exists(path)
            ? null
            : (options.links?.[path] ?? path),
        ),
      symlinks: () => Promise.resolve([]),
    },
    now: () => new Date(time),
    sleep: (ms) => {
      time += ms;
      return Promise.resolve();
    },
    log: (message) => logs.push(message),
    makeTempDir: () => {
      tempDirs += 1;
      return Promise.resolve(`/var/lib/dokkr-agent/builds/b-${tempDirs}`);
    },
    httpStatus: (url) => {
      healthUrls.push(url);
      const status = health.length > 1 ? health.shift() : health[0];
      return Promise.resolve(status ?? null);
    },
    postLog:
      options.postLog ??
      ((body) => {
        posted.push(body);
        return Promise.resolve();
      }),
    // Timers never fire on their own. Tests flush the log explicitly.
    schedule: () => () => undefined,
    resources: () => ({ memoryBytes: 4 * 2 ** 30, cpus: 2 }),
    askpassPath: "/usr/local/bin/dokkr-agent",
    putFile: (url, path) => {
      uploaded.push({ url, path });
      const status =
        uploadStatus.length > 1 ? uploadStatus.shift() : uploadStatus[0];
      return Promise.resolve({ status: status ?? null, sizeBytes: 1234 });
    },
    moveFiles: {
      send: (request) => {
        moved.push({ direction: "send", request });
        const status = options.moveStatus?.send;
        return Promise.resolve({
          status: status === undefined ? 200 : status,
          sizeBytes: 4321,
        });
      },
      fetch: (request) => {
        moved.push({ direction: "fetch", request });
        const status = options.moveStatus?.fetch;
        return Promise.resolve({
          status: status === undefined ? 200 : status,
          sizeBytes: 4321,
        });
      },
    },
    findSqliteFiles: (dir) => Promise.resolve(options.sqlite?.[dir] ?? []),
  };
  const runtime: HostRuntime = { ctx, lock: createLock() };
  const lines = () => calls.map((call) => call.line);
  return {
    ctx,
    runtime,
    calls,
    files,
    modes,
    written,
    removed,
    logs,
    posted,
    healthUrls,
    uploaded,
    moved,
    pipes,
    lines,
  };
}
