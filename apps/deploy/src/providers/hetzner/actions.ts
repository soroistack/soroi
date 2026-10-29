import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import type { Clock } from "~/providers/hetzner/clock";
import { systemClock } from "~/providers/hetzner/clock";

type RawAction = CloudResponse<"/actions">["actions"][number];

export type ActionStatus = RawAction["status"];

export interface Action {
  id: number;
  command: string;
  status: ActionStatus;
  progress: number;
  startedAt: string;
  finishedAt: string | null;
  resources: { id: number; type: string }[];
  error: { code: string; message: string } | null;
}

// Keeps each `GET /actions?id=…` URL short.
export const ACTION_BATCH_SIZE = 25;

export function toAction(raw: RawAction): Action {
  return {
    id: raw.id,
    command: raw.command,
    status: raw.status,
    progress: raw.progress,
    startedAt: raw.started,
    finishedAt: raw.finished,
    resources: raw.resources.map(({ id, type }) => ({ id, type })),
    error: raw.error
      ? { code: raw.error.code, message: raw.error.message }
      : null,
  };
}

// Reads many actions with `GET /actions?id=…&id=…`, in batches. Never uses the deprecated per-resource action endpoints.
export async function getActions(
  client: CloudClient,
  ids: number[],
): Promise<Action[]> {
  const unique = [...new Set(ids)];
  const actions: Action[] = [];
  for (let start = 0; start < unique.length; start += ACTION_BATCH_SIZE) {
    const batch = unique.slice(start, start + ACTION_BATCH_SIZE);
    const body = await client.get("/actions", {
      query: { id: batch },
    });
    actions.push(...body.actions.map(toAction));
  }
  return actions;
}

export async function getAction(client: CloudClient, id: number) {
  const [action] = await getActions(client, [id]);
  return action ?? null;
}

// Polls one action until it is no longer running. Backoff goes from 1 s to 10 s. The background poller batches instead.
export async function waitForAction(
  client: CloudClient,
  id: number,
  options: {
    onProgress?: (action: Action) => void;
    signal?: AbortSignal;
    clock?: Clock;
    initialDelayMs?: number;
    maxDelayMs?: number;
  } = {},
): Promise<Action> {
  const clock = options.clock ?? systemClock;
  const maxDelayMs = options.maxDelayMs ?? 10_000;
  let delayMs = options.initialDelayMs ?? 1000;
  for (;;) {
    options.signal?.throwIfAborted();
    const action = await getAction(client, id);
    if (!action) throw new Error(`Hetzner action ${id} was not found`);
    options.onProgress?.(action);
    if (action.status !== "running") return action;
    await clock.sleep(delayMs, options.signal);
    delayMs = Math.min(delayMs * 2, maxDelayMs);
  }
}
