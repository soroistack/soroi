import type { DeploymentStatus } from "~/features/apps/apps";
import type { StackOverview } from "~/features/apps/server/stack-overview";
import type {
  MoonState,
  OrbitInput,
} from "~/features/home/components/orbit-map-layout";
import { isDeploymentActive } from "~/features/apps/components/app-status";

type StackApp = StackOverview["apps"][number];

// Deploys show first: a build in progress launches, a failed last deploy pulses red.
export function moonState(app: {
  status: StackApp["status"];
  lastDeployment: { status: DeploymentStatus } | null;
}): MoonState {
  const last = app.lastDeployment?.status;
  if (last && isDeploymentActive(last)) return "deploying";
  if (last === "failed" || app.status === "failed") return "failed";
  if (app.status === "live") return "live";
  return "idle";
}

// Dokkr itself joins its server as a live moon. It serves its own domain, so it counts as online.
export function orbitInputOf(
  stack: StackOverview,
  dokkr: {
    id: string;
    serverId: string | null;
    memoryBytes: number;
  } | null = null,
): OrbitInput {
  const dokkrMoon =
    dokkr?.serverId != null
      ? [
          {
            id: dokkr.id,
            name: "Dokkr",
            serverId: dokkr.serverId,
            cpuPercent: null,
            memoryBytes: dokkr.memoryBytes,
            memoryLimitBytes: null,
            state: "live" as const,
            online: true,
          },
        ]
      : [];
  return {
    servers: stack.servers.map((server) => ({
      id: server.id,
      name: server.name,
      status: server.status,
      memoryGb: server.serverType.memoryGb,
      cpuPercent: server.appServer?.cpuPercent ?? null,
      networks: server.networks,
      sharedPostgres: server.sharedPostgres !== null,
    })),
    apps: [
      ...dokkrMoon,
      ...stack.apps.map((app) => ({
        id: app.id,
        name: app.name,
        serverId: app.server?.id ?? null,
        cpuPercent: app.live?.cpuPercent ?? null,
        memoryBytes: app.live?.memoryBytes ?? null,
        memoryLimitBytes: app.live?.memoryLimitBytes ?? null,
        state: moonState(app),
        online: app.domains.some((domain) => domain.status === "active"),
      })),
    ],
    databases: stack.databases.map((database) => ({
      id: database.id,
      name: database.name,
      status: database.status,
      networks: database.networks,
    })),
    volumes: stack.volumes.map((volume) => ({
      id: volume.id,
      sizeGb: volume.sizeGb,
      serverId: volume.serverId,
    })),
  };
}
