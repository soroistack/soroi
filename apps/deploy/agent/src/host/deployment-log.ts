import type { DeploymentLogRequest } from "~/features/apps/host-protocol";

import type { HostContext } from "./host-context";
import type { Scrub } from "./scrub";

type Stream = DeploymentLogRequest["stream"];

const MAX_LINES = 200;
const MAX_LINE_LENGTH = 4_000;
const FLUSH_AFTER_MS = 1_000;
const MAX_ATTEMPTS = 6;

// Sends deployment log lines to Orbit in batches, in order. `seq` counts batches per deployment,
// so Orbit can drop a batch it already has after a retry. Every line is scrubbed first.
// A batch that still fails after the retries is dropped: logs never fail a deploy.
export function createDeploymentLog(
  ctx: Pick<HostContext, "postLog" | "sleep" | "schedule" | "log">,
  input: { deploymentId: string; scrub: Scrub },
) {
  let seq = 0;
  let buffer: { stream: Stream; lines: string[] } | null = null;
  let cancelTimer: (() => void) | null = null;
  let sending: Promise<void> = Promise.resolve();

  async function send(body: DeploymentLogRequest) {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      try {
        await ctx.postLog(body);
        return;
      } catch {
        await ctx.sleep(Math.min(16_000, 500 * 2 ** attempt));
      }
    }
    ctx.log(
      `Dropped ${body.lines.length} log lines of deployment ${body.deploymentId}`,
    );
  }

  function cut() {
    cancelTimer?.();
    cancelTimer = null;
    if (!buffer || buffer.lines.length === 0) return;
    const body: DeploymentLogRequest = {
      deploymentId: input.deploymentId,
      stream: buffer.stream,
      seq,
      lines: buffer.lines,
    };
    seq += 1;
    buffer = null;
    sending = sending.then(() => send(body));
  }

  function line(stream: Stream, text: string) {
    if (buffer && buffer.stream !== stream) cut();
    buffer ??= { stream, lines: [] };
    buffer.lines.push(
      input.scrub(text.replace(/\r/g, "")).slice(0, MAX_LINE_LENGTH),
    );
    if (buffer.lines.length >= MAX_LINES) cut();
    else cancelTimer ??= ctx.schedule(cut, FLUSH_AFTER_MS);
  }

  return {
    line,
    // Returns a line callback for one stream, for RunOptions.onLine.
    stream: (stream: Stream) => (text: string) => line(stream, text),
    // Sends what is buffered and waits for every batch so far.
    flush: async () => {
      cut();
      await sending;
    },
  };
}

export type DeploymentLog = ReturnType<typeof createDeploymentLog>;
