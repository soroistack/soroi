import type { DeploymentStatus } from "~/features/apps/apps";
import type { StackOverview } from "~/features/apps/server/stack-overview";
import type {
  MoonState,
  OrbitInput,
} from "~/features/home/components/orbit-map-layout";
import type { DomainTone } from "~/features/home/components/orbit-map-outposts";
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

// Active serves traffic. Pending waits for DNS records or nameservers.
export function domainTone(status: string): DomainTone {
  if (status === "active") return "active";
  if (status === "error") return "error";
  return "pending";
}

export function orbitInputOf(stack: StackOverview): OrbitInput {
  return {
    servers: stack.servers.map((server) => ({
      id: server.id,
      name: server.name,
      status: server.status,
      memoryGb: server.serverType.memoryGb,
      cpuPercent: server.appServer?.cpuPercent ?? null,
      networks: server.networks,
    })),
    apps: stack.apps.map((app) => ({
      id: app.id,
      name: app.name,
      serverId: app.server?.id ?? null,
      cpuPercent: app.live?.cpuPercent ?? null,
      memoryBytes: app.live?.memoryBytes ?? null,
      memoryLimitBytes: app.live?.memoryLimitBytes ?? null,
      state: moonState(app),
    })),
    databases: stack.databases.map((database) => ({
      id: database.id,
      name: database.name,
      status: database.status,
      networks: database.networks,
    })),
    domains: [
      ...stack.zones.map((zone) => ({
        id: zone.id,
        name: zone.name,
        kind: "zone" as const,
        tone: domainTone(zone.status),
        appId: null,
        serverIds: zone.serverIds,
      })),
      ...stack.apps.flatMap((app) =>
        app.domains.map((domain) => ({
          id: `app:${domain.domain}`,
          name: domain.domain,
          kind: "app" as const,
          tone: domainTone(domain.status),
          appId: app.id,
          serverIds: [],
        })),
      ),
    ],
    volumes: stack.volumes.map((volume) => ({
      id: volume.id,
      name: volume.name,
      sizeGb: volume.sizeGb,
      serverId: volume.serverId,
    })),
    storage: stack.storageBoxes.map((box) => ({
      id: box.id,
      name: box.name,
      usedBytes: box.usedBytes,
      sizeBytes: box.sizeBytes,
    })),
  };
}
