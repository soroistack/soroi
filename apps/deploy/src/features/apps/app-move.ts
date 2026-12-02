import type {
  AppDatabaseStatus,
  AppPostgresStatus,
} from "~/features/app-databases/app-databases";
import type { DeploymentStatus } from "~/features/apps/apps";
import { z } from "zod/v4";

// Moving an app to another app server of the workspace. A move runs as a row (app_move) that
// a driver advances phase by phase as agent results arrive. Until the domains move, any failure
// starts the app on the old server again. After that, a failure waits for a retry.

export const APP_MOVE_STATUSES = [
  "running",
  "rolling_back",
  "done",
  "rolled_back",
  "failed",
] as const;
export type AppMoveStatus = (typeof APP_MOVE_STATUSES)[number];

// Moves that hold the app: no other move or app change starts while one exists.
export const OPEN_MOVE_STATUSES = [
  "running",
  "rolling_back",
  "failed",
] as const satisfies readonly AppMoveStatus[];

export const APP_MOVE_PHASES = [
  "prepare_target",
  "stop_source",
  "export",
  "import",
  "deploy",
  "switch",
  "cleanup",
  "rollback",
] as const;
export type MovePhase = (typeof APP_MOVE_PHASES)[number];

export const MOVE_PHASE_LABELS: Record<MovePhase, string> = {
  prepare_target: "Preparing the database on the new server",
  stop_source: "Stopping the app on the old server",
  export: "Copying the data off the old server",
  import: "Restoring the data on the new server",
  deploy: "Starting the app on the new server",
  switch: "Moving the domains",
  cleanup: "Removing the app from the old server",
  rollback: "Starting the app on the old server again",
};

// The phases a move runs, in order. Without data the old app keeps serving until the switch.
export function movePhases(input: {
  database: boolean;
  volume: boolean;
  deployed: boolean;
}): MovePhase[] {
  const data = input.database || input.volume;
  return [
    ...(input.database ? (["prepare_target"] as const) : []),
    ...(data && input.deployed ? (["stop_source"] as const) : []),
    ...(data ? (["export", "import"] as const) : []),
    "deploy",
    "switch",
    "cleanup",
  ];
}

// Phases before this one can roll back. From here on the domains point at the new server.
export function isSwitched(phase: MovePhase) {
  return phase === "cleanup";
}

// A phase that waits longer than this failed. Deploys have their own two-hour limit.
export const MOVE_PHASE_TIMEOUT_MS: Record<MovePhase, number> = {
  prepare_target: 30 * 60_000,
  stop_source: 15 * 60_000,
  export: 6 * 60 * 60_000,
  import: 6 * 60 * 60_000,
  deploy: 3 * 60 * 60_000,
  switch: 30 * 60_000,
  cleanup: 2 * 60 * 60_000,
  rollback: 60 * 60_000,
};

export type CommandState = "pending" | "sent" | "done" | "failed";

export interface MoveFacts {
  status: AppMoveStatus;
  phase: MovePhase;
  phases: readonly MovePhase[];
  // The agent commands the phase waits for.
  commands: { status: CommandState; error: string | null }[];
  // The deploy phase's deployment.
  deployment: { status: DeploymentStatus; error: string | null } | null;
  // prepare_target: the new database and the shared Postgres it lives in.
  target: {
    database: { status: AppDatabaseStatus; message: string | null } | null;
    instance: { status: AppPostgresStatus; message: string | null } | null;
  };
  phaseAgeMs: number;
}

export type MoveDecision =
  | { kind: "wait" }
  | { kind: "next"; phase: MovePhase }
  | { kind: "done" }
  | { kind: "rolled_back" }
  | { kind: "fail"; reason: string };

const WAIT: MoveDecision = { kind: "wait" };

function failedCommand(facts: MoveFacts) {
  return facts.commands.find((command) => command.status === "failed") ?? null;
}

function allDone(facts: MoveFacts) {
  return facts.commands.every((command) => command.status === "done");
}

function timedOut(facts: MoveFacts) {
  return facts.phaseAgeMs > MOVE_PHASE_TIMEOUT_MS[facts.phase];
}

const TIMEOUT_REASON =
  "The server did not answer in time. Is it running, and is its agent up to date?";

function nextOf(facts: MoveFacts): MoveDecision {
  const index = facts.phases.indexOf(facts.phase);
  const next = index === -1 ? undefined : facts.phases[index + 1];
  return next ? { kind: "next", phase: next } : { kind: "done" };
}

// What the driver does next. Pure: the driver gathers the facts and carries the decision out.
export function decideMove(facts: MoveFacts): MoveDecision {
  if (facts.status === "rolling_back") {
    const failed = failedCommand(facts);
    if (failed) {
      return {
        kind: "fail",
        reason: `The app did not start again on the old server: ${failed.error ?? "unknown error"}`,
      };
    }
    if (allDone(facts)) return { kind: "rolled_back" };
    if (timedOut(facts)) {
      return {
        kind: "fail",
        reason: `The app did not start again on the old server. ${TIMEOUT_REASON}`,
      };
    }
    return WAIT;
  }
  if (facts.status !== "running") return WAIT;

  const label = MOVE_PHASE_LABELS[facts.phase];
  const failed = failedCommand(facts);
  if (failed) {
    return {
      kind: "fail",
      reason: `${label} failed: ${failed.error ?? "unknown error"}`,
    };
  }
  if (facts.phase === "prepare_target") {
    const { instance, database } = facts.target;
    if (instance?.status === "failed" || instance?.status === "removing") {
      return {
        kind: "fail",
        reason: `${label} failed: ${instance.message ?? "the shared Postgres did not start"}`,
      };
    }
    if (database?.status === "failed") {
      return {
        kind: "fail",
        reason: `${label} failed: ${database.message ?? "the database was not created"}`,
      };
    }
    if (
      !allDone(facts) ||
      instance?.status !== "ready" ||
      database?.status !== "ready"
    ) {
      return timedOut(facts) ? { kind: "fail", reason: TIMEOUT_REASON } : WAIT;
    }
    return nextOf(facts);
  }
  if (facts.phase === "deploy" && facts.deployment) {
    const { status, error } = facts.deployment;
    if (status === "live") return nextOf(facts);
    if (status === "failed" || status === "cancelled") {
      return {
        kind: "fail",
        reason: `${label} failed: ${error ?? `the deploy was ${status}`}`,
      };
    }
    if (status === "superseded") return nextOf(facts);
    return timedOut(facts) ? { kind: "fail", reason: TIMEOUT_REASON } : WAIT;
  }
  if (!allDone(facts)) {
    return timedOut(facts) ? { kind: "fail", reason: TIMEOUT_REASON } : WAIT;
  }
  return nextOf(facts);
}

export const moveAppInput = z.object({
  appId: z.uuid().describe("The app ID from list_apps."),
  serverId: z
    .uuid()
    .describe(
      "Soroi Deploy ID of the app server to move the app to, from list_servers. Another ready app server of the workspace.",
    ),
});
