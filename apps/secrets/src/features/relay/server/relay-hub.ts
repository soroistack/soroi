import type { RelayRequest, RelayTool } from "~/features/relay/relay-types";
import { randomUUID } from "node:crypto";

// Relay requests live in this process only: Secrets runs as one server. With more than one,
// listeners and pending requests would need a shared bus such as Postgres LISTEN/NOTIFY.

type Listener = {
  send(event: "request" | "done", data: unknown): void;
};

type Pending = {
  userId: string;
  source: string;
  settle(answer: RelayAnswer): void;
};

export type RelayAnswer =
  | { ok: true; output: unknown }
  | { ok: false; error: string };

const listeners = new Map<string, Set<Listener>>();
const pending = new Map<string, Pending>();
const arrivals = new Map<string, Set<() => void>>();

export const NO_DEVICE =
  "No device with your vault keys is online. Open Soroi Secrets on your computer, phone or in the browser, unlock it, and try again.";

export function listen(userId: string, listener: Listener) {
  const set = listeners.get(userId) ?? new Set();
  set.add(listener);
  listeners.set(userId, set);
  for (const wake of arrivals.get(userId) ?? []) wake();
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(userId);
  };
}

function waitForListener(userId: string, ms: number) {
  if (listeners.get(userId)?.size) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const set = arrivals.get(userId) ?? new Set();
    const done = (found: boolean) => {
      clearTimeout(timer);
      set.delete(wake);
      if (set.size === 0) arrivals.delete(userId);
      resolve(found);
    };
    const wake = () => done(true);
    const timer = setTimeout(() => done(false), ms);
    set.add(wake);
    arrivals.set(userId, set);
  });
}

// Sends the request to every online device of the person. The first answer wins.
export async function ask(
  input: {
    userId: string;
    workspaceId: string;
    tool: RelayTool;
    input: Record<string, unknown>;
    agent: string;
    source: string;
  },
  timing = { pickupMs: 20_000, answerMs: 50_000 },
): Promise<RelayAnswer> {
  if (!(await waitForListener(input.userId, timing.pickupMs))) {
    return { ok: false, error: NO_DEVICE };
  }
  const request: RelayRequest = {
    requestId: randomUUID(),
    tool: input.tool,
    input: input.input,
    agent: input.agent,
    source: input.source,
    workspaceId: input.workspaceId,
  };
  return new Promise<RelayAnswer>((resolve) => {
    const finish = (answer: RelayAnswer) => {
      clearTimeout(timer);
      pending.delete(request.requestId);
      for (const listener of listeners.get(input.userId) ?? []) {
        listener.send("done", { requestId: request.requestId });
      }
      resolve(answer);
    };
    const timer = setTimeout(
      () =>
        finish({
          ok: false,
          error:
            "Your device did not answer in time. If it asked you to approve, approve it and try again.",
        }),
      timing.answerMs,
    );
    pending.set(request.requestId, {
      userId: input.userId,
      source: input.source,
      settle: finish,
    });
    for (const listener of listeners.get(input.userId) ?? []) {
      listener.send("request", request);
    }
  });
}

export function respond(
  userId: string,
  requestId: string,
  answer: RelayAnswer,
) {
  const found = pending.get(requestId);
  if (!found || found.userId !== userId) return false;
  found.settle(answer);
  return true;
}

// The source to store with a push the device makes for an open request.
export function sourceOf(userId: string, requestId: string) {
  const found = pending.get(requestId);
  return found && found.userId === userId ? found.source : null;
}
