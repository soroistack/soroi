import type { DeploymentStatus } from "~/features/apps/apps";

export interface DeployMarker {
  id: string;
  t: number;
  label: string;
  tone: "neutral" | "danger";
}

interface DeployInput {
  id: string;
  appId: string;
  appName: string;
  number: number;
  status: DeploymentStatus;
  startedAt: Date | null;
  finishedAt: Date | null;
}

function markOf(deploy: DeployInput) {
  switch (deploy.status) {
    case "live":
    case "superseded":
      return { at: deploy.finishedAt, suffix: "", tone: "neutral" as const };
    case "failed":
      return {
        at: deploy.finishedAt,
        suffix: " failed",
        tone: "danger" as const,
      };
    case "building":
    case "releasing":
      return {
        at: deploy.startedAt,
        suffix: " deploying",
        tone: "neutral" as const,
      };
    case "queued":
    case "cancelled":
      return null;
  }
}

// Dokkr's own deploys, from its deploy history. Dokkr runs outside Docker, so they are not app deploys.
export function dokkrDeployMarkersOf(
  deploys: readonly { at: Date; commit: string }[],
): DeployMarker[] {
  return deploys.map((deploy) => ({
    id: `dokkr-${deploy.at.getTime()}`,
    t: deploy.at.getTime(),
    label: `Soroi Deploy ${deploy.commit}`,
    tone: "neutral",
  }));
}

// Deploys of apps on one server, as marks on its telemetry charts. A finished deploy is marked
// when it ended, a running one when it started. Queued and cancelled deploys changed nothing.
export function deployMarkersOf(
  deploys: readonly DeployInput[],
  appIdsOnServer: ReadonlySet<string>,
): DeployMarker[] {
  return deploys.flatMap((deploy): DeployMarker[] => {
    if (!appIdsOnServer.has(deploy.appId)) return [];
    const mark = markOf(deploy);
    if (!mark?.at) return [];
    return [
      {
        id: deploy.id,
        t: mark.at.getTime(),
        label: `${deploy.appName} #${deploy.number}${mark.suffix}`,
        tone: mark.tone,
      },
    ];
  });
}
