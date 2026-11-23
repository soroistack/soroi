import { spawn } from "node:child_process";

export interface ProcessResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  // Written to stdin. SQL with password verifiers goes here, never into argv.
  input?: string;
  timeoutMs?: number;
  env?: Record<string, string>;
  // Gets each output line as it arrives, stdout and stderr mixed. Build logs stream through this.
  onLine?: (line: string) => void;
}

// Runs a program with an argument array. There is no shell, so arguments are never re-parsed.
export type RunProcess = (
  command: string,
  args: string[],
  options?: RunOptions,
) => Promise<ProcessResult>;

const MAX_OUTPUT = 1024 * 1024;

export const runProcess: RunProcess = (command, args, options = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, LC_ALL: "C", ...options.env },
      shell: false,
    });
    let stdout = "";
    let stderr = "";
    const pending = { stdout: "", stderr: "" };
    const emit = (stream: "stdout" | "stderr", text: string, end: boolean) => {
      const onLine = options.onLine;
      if (!onLine) return;
      const lines = (pending[stream] + text).split("\n");
      pending[stream] = end ? "" : (lines.pop() ?? "");
      for (const line of lines) if (line !== "" || !end) onLine(line);
    };
    child.stdout.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      if (stdout.length < MAX_OUTPUT) stdout += text;
      emit("stdout", text, false);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      if (stderr.length < MAX_OUTPUT) stderr += text;
      emit("stderr", text, false);
    });
    const timer = options.timeoutMs
      ? setTimeout(() => child.kill("SIGKILL"), options.timeoutMs)
      : null;
    child.on("error", (error) => {
      if (timer) clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      emit("stdout", "", true);
      emit("stderr", "", true);
      resolve({ code: code ?? -1, stdout, stderr });
    });
    child.stdin.end(options.input ?? "");
  });

// Throws with the last lines of stderr when the program fails. Secrets in `redact` never appear in the error.
export async function runChecked(
  run: RunProcess,
  command: string,
  args: string[],
  options: RunOptions & { redact?: string[] } = {},
) {
  const result = await run(command, args, options);
  if (result.code !== 0) {
    throw new Error(
      `${command} ${args[0] ?? ""} exited with ${result.code}: ${tail(redactText(result.stderr || result.stdout, options.redact ?? []))}`,
    );
  }
  return result;
}

export function tail(text: string, lines = 8) {
  return text.trim().split("\n").slice(-lines).join("\n").slice(-2000);
}

// psql echoes the failing statement after "LINE n:". Those lines can hold a password verifier.
export function redactText(text: string, secrets: string[]) {
  let result = text
    .split("\n")
    .filter(
      (line) => !/^\s*LINE \d+:/.test(line) && !line.includes("SCRAM-SHA-256$"),
    )
    .join("\n");
  for (const secret of secrets) {
    if (secret.length >= 4) result = result.replaceAll(secret, "[redacted]");
  }
  return result;
}

export type FollowStream = "stdout" | "stderr";

// Runs a program that keeps printing, e.g. `docker logs --follow`. Lines arrive with their stream.
// onExit runs once, also when the program cannot start.
export type FollowProcess = (
  command: string,
  args: string[],
  handlers: {
    onLine: (stream: FollowStream, line: string) => void;
    onExit: () => void;
  },
) => { stop: () => void };

export const followProcess: FollowProcess = (command, args, handlers) => {
  const child = spawn(command, args, {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, LC_ALL: "C" },
    shell: false,
  });
  const pending: Record<FollowStream, string> = { stdout: "", stderr: "" };
  const read = (stream: FollowStream) => (chunk: Buffer) => {
    const lines = (pending[stream] + chunk.toString("utf8")).split("\n");
    pending[stream] = lines.pop() ?? "";
    for (const line of lines) handlers.onLine(stream, line);
  };
  child.stdout.on("data", read("stdout"));
  child.stderr.on("data", read("stderr"));
  let exited = false;
  const exit = () => {
    if (exited) return;
    exited = true;
    for (const stream of ["stdout", "stderr"] as const) {
      if (pending[stream] !== "") handlers.onLine(stream, pending[stream]);
    }
    handlers.onExit();
  };
  child.on("error", exit);
  child.on("close", exit);
  return { stop: () => child.kill("SIGTERM") };
};
