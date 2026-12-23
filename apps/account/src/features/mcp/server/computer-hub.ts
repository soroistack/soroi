import { randomUUID } from "node:crypto";
import type { RelayAccess } from "@soroi/mcp";

// Open calls live in this process only: Account runs as one server. With more than one, they
// would need a shared bus such as Postgres LISTEN/NOTIFY. A computer is its key hash here.

export type ComputerRequest = {
  id: string;
  tool: string;
  arguments: Record<string, unknown>;
  access: RelayAccess;
  agent: string;
};

export type ToolResult = {
  content: (
    | { type: "text"; text: string }
    | { type: "image"; data: string; mimeType: string }
  )[];
  isError: boolean;
};

type Line = {
  queue: ComputerRequest[];
  // Ends the open call of the computer, if there is one.
  wake: (() => void) | null;
  seenAt: number;
};

const HOLD_MS = 25_000;
// The time a computer may take between two calls before it counts as offline.
const GAP_MS = 10_000;
const ANSWER_MS = 120_000;

const lines = new Map<string, Line>();
const pending = new Map<
  string,
  { computer: string; settle: (result: ToolResult) => void }
>();

function lineOf(computer: string) {
  const line = lines.get(computer) ?? { queue: [], wake: null, seenAt: 0 };
  lines.set(computer, line);
  return line;
}

export function isOnline(computer: string) {
  const line = lines.get(computer);
  return Boolean(line && (line.wake || Date.now() - line.seenAt < GAP_MS));
}

// The open requests for the computer. Waits for one when there is none. A computer that was away
// gets its answer at once, so it can show that it is connected.
export async function nextRequests(
  computer: string,
  signal: AbortSignal,
  holdMs = HOLD_MS,
) {
  const back = !isOnline(computer);
  const line = lineOf(computer);
  line.wake?.();
  if (line.queue.length === 0 && !back) {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", done);
        if (line.wake === done) line.wake = null;
        resolve();
      };
      const timer = setTimeout(done, holdMs);
      signal.addEventListener("abort", done);
      line.wake = done;
    });
  }
  line.seenAt = Date.now();
  // A call that was cut off takes nothing, so the next one gets the requests.
  if (signal.aborted) return [];
  return line.queue.splice(0).filter((request) => pending.has(request.id));
}

export function askComputer(
  computer: string,
  request: Omit<ComputerRequest, "id">,
  answerMs = ANSWER_MS,
): Promise<ToolResult | null> {
  if (!isOnline(computer)) return Promise.resolve(null);
  const id = randomUUID();
  return new Promise((resolve) => {
    const settle = (result: ToolResult | null) => {
      clearTimeout(timer);
      pending.delete(id);
      resolve(result);
    };
    const timer = setTimeout(() => settle(null), answerMs);
    pending.set(id, { computer, settle });
    const line = lineOf(computer);
    line.queue.push({ id, ...request });
    line.wake?.();
  });
}

export function answerRequest(
  computer: string,
  id: string,
  result: ToolResult,
) {
  const open = pending.get(id);
  if (open?.computer !== computer) return false;
  open.settle(result);
  return true;
}

// Ends the open call and drops what waits, after the person cut the access.
export function dropComputer(computer: string) {
  lines.get(computer)?.wake?.();
  lines.delete(computer);
}
