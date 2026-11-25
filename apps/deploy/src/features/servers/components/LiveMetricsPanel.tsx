import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useSubscription } from "@trpc/tanstack-react-query";
import { useLiveApps } from "~/features/apps/components/use-live-apps";
import { useDokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { DiskHistoryChart } from "~/features/servers/components/DiskHistoryChart";
import {
  deployMarkersOf,
  dokkrDeployMarkersOf,
} from "~/features/servers/deploy-markers";
import { appendDiskReading } from "~/features/servers/disk-history";
import {
  formatBytesPerSecond,
  formatPercent,
} from "~/features/servers/format-metrics";
import {
  LIVE_DISK_WINDOW,
  LIVE_METRICS_INTERVAL_MS,
  METRIC_WINDOWS,
} from "~/features/servers/servers";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";
import { LiveChart } from "~/ui/LiveChart";

export function LiveMetricsPanel({ server }: { server: ServerDetailData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const diskQuery = trpc.servers.diskHistory.queryOptions({
    id: server.id,
    window: LIVE_DISK_WINDOW,
  });
  const { data: disk } = useSuspenseQuery(diskQuery);
  const subscription = useSubscription(
    trpc.servers.liveMetrics.subscriptionOptions(
      { id: server.id },
      {
        onData: (event) => {
          queryClient.setQueryData(diskQuery.queryKey, (readings) =>
            readings
              ? appendDiskReading(
                  readings,
                  event.data.disk,
                  METRIC_WINDOWS[LIVE_DISK_WINDOW].ms,
                )
              : readings,
          );
        },
      },
    ),
  );
  const points = subscription.data?.data.points ?? [];
  // Keeps the app list and recent deploys fresh, so a new deploy shows up on the charts.
  useLiveApps();
  const { data: apps } = useSuspenseQuery(trpc.apps.list.queryOptions());
  const { data: deploys } = useSuspenseQuery(
    trpc.apps.recentDeployments.queryOptions(),
  );
  const dokkr = useDokkrApp();
  const markers = [
    ...deployMarkersOf(
      deploys,
      new Set(
        apps.filter((app) => app.server?.id === server.id).map((app) => app.id),
      ),
    ),
    ...(dokkr?.serverId === server.id
      ? dokkrDeployMarkersOf(dokkr.deploys)
      : []),
  ];
  const series = (key: "cpu" | "netIn" | "netOut") =>
    points.map((point) => ({ t: point.t, v: point[key] }));

  return (
    <GlassPanel brackets className="flex flex-col gap-5 p-4 sm:p-5">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-fg text-base font-semibold">Live telemetry</h2>
        <span className="text-fg-subtle font-mono text-xs">
          {subscription.status === "error"
            ? "telemetry unavailable"
            : `every ${LIVE_METRICS_INTERVAL_MS / 1000}s · last 5 min`}
        </span>
      </header>
      {server.status === "off" ? (
        <p className="text-fg-muted text-sm">
          The server is off. Telemetry starts again when it runs.
        </p>
      ) : null}
      <LiveChart
        label="CPU, all cores"
        unit="%"
        points={series("cpu")}
        min={0}
        max={100}
        intervalMs={LIVE_METRICS_INTERVAL_MS}
        format={formatPercent}
        markers={markers}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <LiveChart
          label="Network in"
          points={series("netIn")}
          min={0}
          intervalMs={LIVE_METRICS_INTERVAL_MS}
          format={formatBytesPerSecond}
          markers={markers}
        />
        <LiveChart
          label="Network out"
          tone="flare"
          points={series("netOut")}
          min={0}
          intervalMs={LIVE_METRICS_INTERVAL_MS}
          format={formatBytesPerSecond}
          markers={markers}
        />
      </div>
      {disk && disk.length > 0 ? (
        <DiskHistoryChart
          readings={disk}
          label="Disk used, last 24 hours"
          markers={markers}
        />
      ) : null}
    </GlassPanel>
  );
}
