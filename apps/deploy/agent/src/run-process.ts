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
    // A program that exits without reading its input must not crash the agent with EPIPE.
    child.stdin.on("error", () => undefined);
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

export interface PipeStep {
  command: string;
  args: string[];
  secretFd3?: string;
}

// Runs `producer | consumer` without a shell, so the data streams and never sits in memory.
export type RunPipe = (
  producer: PipeStep,
  consumer: PipeStep,
  options?: { timeoutMs?: number },
) => Promise<{ producer: ProcessResult; consumer: ProcessResult }>;

// The producer's stdout is the piped data, so only the consumer's is read.
function collect(child: ReturnType<typeof spawn>, readStdout: boolean) {
  return new Promise<ProcessResult>((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    if (readStdout) {
      child.stdout?.on("data", (chunk: Buffer) => {
        if (stdout.length < MAX_OUTPUT) stdout += chunk.toString("utf8");
      });
    }
    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT) stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? -1, stdout, stderr }));
  });
}

export const runPipe: RunPipe = async (producer, consumer, options = {}) => {
  const env = { ...process.env, LC_ALL: "C" };
  const first = spawn(producer.command, producer.args, {
    stdio: ["ignore", "pipe", "pipe", "pipe"],
    env,
    shell: false,
  });
  // Bun cannot hand one child's stdout to another as stdio, so the data passes through a stream pipe.
  const second = spawn(consumer.command, consumer.args, {
    stdio: ["pipe", "pipe", "pipe", "pipe"],
    env,
    shell: false,
  });
  const firstDone = collect(first, false);
  const secondDone = collect(second, true);
  // The consumer may exit early. The producer then gets EPIPE and fails on its own.
  second.stdin.on("error", () => undefined);
  first.stdout?.pipe(second.stdin);
  for (const [child, step] of [
    [first, producer],
    [second, consumer],
  ] as const) {
    const fd3 = child.stdio[3] as NodeJS.WritableStream | null;
    fd3?.on("error", () => undefined);
    fd3?.end(step.secretFd3 ?? "");
  }
  const timer = options.timeoutMs
    ? setTimeout(() => {
        first.kill("SIGKILL");
        second.kill("SIGKILL");
      }, options.timeoutMs)
    : null;
  try {
    const [producerResult, consumerResult] = await Promise.all([
      firstDone,
      secondDone,
    ]);
    return { producer: producerResult, consumer: consumerResult };
  } catch (error) {
    first.kill("SIGKILL");
    second.kill("SIGKILL");
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
};
