import type { DeploymentStatus } from "~/features/apps/apps";
import { FINAL_DEPLOYMENT_STATUSES } from "~/features/apps/apps";

// queued → building → releasing → live → superseded
//    ↘ cancelled   ↘ failed  ↘ failed
// Only one deployment per app is building or releasing. A newer queued one cancels older queued ones.
const ALLOWED: Record<DeploymentStatus, readonly DeploymentStatus[]> = {
  queued: ["building", "cancelled", "failed"],
  building: ["releasing", "live", "failed"],
  releasing: ["live", "failed"],
  live: ["superseded"],
  failed: [],
  cancelled: [],
  superseded: [],
};

export function canTransition(from: DeploymentStatus, to: DeploymentStatus) {
  return ALLOWED[from].includes(to);
}

// The statuses a deployment may be in for a move to `to`. Updates filter on them, so a late
// or repeated report never moves a deployment backwards.
export function sourcesFor(to: DeploymentStatus): DeploymentStatus[] {
  return (Object.keys(ALLOWED) as DeploymentStatus[]).filter((from) =>
    ALLOWED[from].includes(to),
  );
}

// Finished: the deployment no longer runs. "live" still changes to "superseded" later.
export function isFinished(status: DeploymentStatus) {
  return (FINAL_DEPLOYMENT_STATUSES as readonly DeploymentStatus[]).includes(
    status,
  );
}

// What a log line on a stream says about progress. Build logs keep "building".
export function statusForLogStream(
  stream: "build" | "release" | "deploy" | "runtime",
): DeploymentStatus | null {
  return stream === "release" || stream === "deploy" ? "releasing" : null;
}

// Picks what to do with the waiting deployments of an app: run the newest when nothing builds,
// cancel every older one.
export function planQueue(
  deployments: readonly {
    id: string;
    number: number;
    status: DeploymentStatus;
  }[],
) {
  const busy = deployments.some(
    (row) => row.status === "building" || row.status === "releasing",
  );
  const queued = deployments
    .filter((row) => row.status === "queued")
    .sort((a, b) => b.number - a.number);
  const [newest, ...older] = queued;
  return {
    dispatch: !busy && newest ? newest.id : null,
    cancel: older.map((row) => row.id),
  };
}
