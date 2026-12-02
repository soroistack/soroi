import type { PlanStatus } from "~/features/operations/operations";
import type {
  StockWaitOperation,
  StockWaitStatus,
} from "~/features/servers/stock-wait";

const MINUTE_MS = 60_000;
export const SHUTDOWN_TIMEOUT_MS = 5 * MINUTE_MS;
export const RESIZE_TIMEOUT_MS = 20 * MINUTE_MS;
export const START_TIMEOUT_MS = 10 * MINUTE_MS;

// "orderable": in stock now. "waiting": sold here, out of stock. "gone": no longer sold here.
export type StockState = "orderable" | "waiting" | "gone";

export interface StockWaitView {
  operation: StockWaitOperation;
  status: StockWaitStatus;
  // The type the wait orders.
  serverType: string;
  startAfterResize: boolean;
  stepStartedAt: Date;
}

export interface StockFacts {
  now: Date;
  stock: StockState;
  // The resized server as Hetzner reports it now. Null when it is gone. Launches have none.
  server?: { status: string; serverType: string } | null;
}

export type StockStep =
  | { kind: "stay" }
  | { kind: "launch" }
  | { kind: "shutdown" }
  | { kind: "resize" }
  | { kind: "start" }
  | { kind: "back_to_waiting"; powerOn: boolean }
  | { kind: "done" }
  | { kind: "fail"; error: string; powerOn: boolean };

const STAY: StockStep = { kind: "stay" };

function fail(error: string, powerOn = false): StockStep {
  return { kind: "fail", error, powerOn };
}

function elapsed(wait: StockWaitView, facts: StockFacts) {
  return facts.now.getTime() - wait.stepStartedAt.getTime();
}

function noLongerSold(wait: StockWaitView, city: string) {
  return `${wait.serverType.toUpperCase()} is no longer sold in ${city}.`;
}

// The next thing the stock queue does with one wait. The job runs it every tick, so each
// answer depends only on the stored wait and what Hetzner reports now.
export function nextStockStep(
  wait: StockWaitView,
  facts: StockFacts,
  city: string,
): StockStep {
  if (wait.operation === "server.create") {
    if (wait.status !== "waiting") return STAY;
    if (facts.stock === "gone") return fail(noLongerSold(wait, city));
    return facts.stock === "orderable" ? { kind: "launch" } : STAY;
  }

  const server = facts.server;
  if (!server) {
    return wait.status === "waiting" || isResizeStep(wait.status)
      ? fail("The server no longer exists.")
      : STAY;
  }
  const resized = server.serverType === wait.serverType;

  switch (wait.status) {
    case "waiting":
      if (resized) return { kind: "done" };
      if (facts.stock === "gone") return fail(noLongerSold(wait, city));
      if (facts.stock !== "orderable") return STAY;
      if (server.status === "running") return { kind: "shutdown" };
      if (server.status === "off") return { kind: "resize" };
      // Starting, rebuilding or migrating: try again on the next tick.
      return STAY;
    case "stopping":
    case "resizing":
      if (resized) return afterResize(wait, server.status);
      if (wait.status === "resizing") {
        return elapsed(wait, facts) > RESIZE_TIMEOUT_MS
          ? fail(
              `The resize did not finish within 20 minutes. "${wait.serverType.toUpperCase()}" was not applied.`,
              wait.startAfterResize && server.status === "off",
            )
          : STAY;
      }
      if (server.status === "off") {
        return facts.stock === "orderable"
          ? { kind: "resize" }
          : { kind: "back_to_waiting", powerOn: wait.startAfterResize };
      }
      return elapsed(wait, facts) > SHUTDOWN_TIMEOUT_MS
        ? fail(
            "The server did not shut down within 5 minutes, so Soroi Deploy did not resize it.",
            server.status !== "running",
          )
        : STAY;
    case "starting":
      if (server.status === "running") return { kind: "done" };
      return elapsed(wait, facts) > START_TIMEOUT_MS
        ? fail(
            `Resized to ${wait.serverType.toUpperCase()}, but the server did not start. Power it on from the server page.`,
          )
        : STAY;
    default:
      return STAY;
  }
}

function isResizeStep(status: StockWaitStatus) {
  return (
    status === "stopping" || status === "resizing" || status === "starting"
  );
}

// The type changed. Start the server only when it ran before, and only once it is off.
function afterResize(wait: StockWaitView, serverStatus: string): StockStep {
  if (!wait.startAfterResize) return { kind: "done" };
  if (serverStatus === "running") return { kind: "done" };
  return serverStatus === "off" ? { kind: "start" } : STAY;
}

// A launch the job left in "launching", e.g. because Dokkr restarted mid-way.
export function recoverLaunch(
  plan: {
    status: PlanStatus;
    error: string | null;
  } | null,
): StockStep {
  if (!plan) return { kind: "back_to_waiting", powerOn: false };
  switch (plan.status) {
    case "executed":
      return { kind: "done" };
    case "executing":
      return fail(
        "Soroi Deploy restarted while it launched this server. Check the server list before you queue it again.",
      );
    case "failed":
      return fail(plan.error ?? "The launch failed.");
    default:
      return { kind: "back_to_waiting", powerOn: false };
  }
}
