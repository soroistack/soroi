// A fake host for agent tests: records every program call and serves scripted output.
import type { AgentConfigFile } from "~/features/databases/agent-protocol";

import type { AgentContext } from "./agent-context";
import type { ProcessResult, RunOptions } from "./run-process";

export interface RecordedCall {
  command: string;
  args: string[];
  input: string | undefined;
}

export function createTestContext(
  options: {
    config?: Partial<AgentConfigFile>;
    // Returns output for a call, or undefined for an empty success.
    respond?: (call: RecordedCall) => Partial<ProcessResult> | undefined;
    files?: Record<string, string>;
  } = {},
) {
  const calls: RecordedCall[] = [];
  const files = new Map(Object.entries(options.files ?? {}));
  const modes = new Map<string, number>();
  const logs: string[] = [];
  let time = Date.parse("2026-10-29T12:00:00Z");
  const ctx: AgentContext = {
    run: (command: string, args: string[], runOptions: RunOptions = {}) => {
      const call = { command, args, input: runOptions.input };
      calls.push(call);
      const response = options.respond?.(call);
      return Promise.resolve({ code: 0, stdout: "", stderr: "", ...response });
    },
    runPipe: () => Promise.reject(new Error("No pipes in this test.")),
    putFile: () => Promise.reject(new Error("No uploads in this test.")),
    appendFromUrl: () =>
      Promise.reject(new Error("No downloads in this test.")),
    files: {
      read: (path) => Promise.resolve(files.get(path) ?? null),
      write: (path, content, mode) => {
        files.set(path, content);
        modes.set(path, mode);
        return Promise.resolve();
      },
      remove: (path) => {
        files.delete(path);
        return Promise.resolve();
      },
      realPath: (path) => Promise.resolve(path),
      symlinks: () => Promise.resolve([]),
    },
    config: {
      baseUrl: "https://dokkr.test",
      bootstrapToken: "odb_bootstrap-token-0123456789",
      mode: "database",
      pgVersion: "17",
      privateNetworkCidr: "10.0.0.0/16",
      volumeDevice: "/dev/disk/by-id/scsi-0HC_Volume_7",
      ...options.config,
    },
    now: () => new Date(time),
    sleep: (ms) => {
      time += ms;
      return Promise.resolve();
    },
    addresses: () => [
      { address: "127.0.0.1", family: "IPv4", internal: true },
      { address: "203.0.113.10", family: "IPv4", internal: false },
      { address: "10.0.0.2", family: "IPv4", internal: false },
    ],
    log: (message) => logs.push(message),
  };
  // Command lines as strings, for readable assertions. SQL from stdin is kept apart.
  const lines = () =>
    calls.map((call) => [call.command, ...call.args].join(" "));
  return { ctx, calls, files, modes, logs, lines };
}
