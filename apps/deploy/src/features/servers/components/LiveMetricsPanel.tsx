import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useSubscription } from "@trpc/tanstack-react-query";
import { useLiveApps } from "~/features/apps/components/use-live-apps";
import { useDokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { useT } from "~/features/i18n/use-t";
import { DiskHistoryChart } from "~/features/servers/components/DiskHistoryChart";
import { MemoryHistoryChart } from "~/features/servers/components/MemoryHistoryChart";
import {
  deployMarkersOf,
  dokkrDeployMarkersOf,
} from "~/features/servers/deploy-markers";
import {
  formatBytesPerSecond,
  formatPercent,
} from "~/features/servers/format-metrics";
import { appendHostReadings } from "~/features/servers/host-history";
import {
  LIVE_HOST_WINDOW,
  LIVE_METRICS_INTERVAL_MS,
  METRIC_WINDOWS,
} from "~/features/servers/servers";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";
import { LiveChart } from "~/ui/LiveChart";

export function LiveMetricsPanel({ server }: { server: ServerDetailData }) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const hostQuery = trpc.servers.hostHistory.queryOptions({
    id: server.id,
    window: LIVE_HOST_WINDOW,
  });
  const { data: host } = useSuspenseQuery(hostQuery);
  const subscription = useSubscription(
    trpc.servers.liveMetrics.subscriptionOptions(
      { id: server.id },
      {
        onData: (event) => {
          queryClient.setQueryData(hostQuery.queryKey, (history) =>
            history
              ? appendHostReadings(
                  history,
                  event.data,
                  METRIC_WINDOWS[LIVE_HOST_WINDOW].ms,
                )
              : history,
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
        <h2 className="text-fg text-base font-semibold">
          {t("servers.liveMetricsPanel.liveTelemetry")}
        </h2>
        <span className="text-fg-subtle font-mono text-xs">
          {subscription.status === "error"
            ? t("servers.liveMetricsPanel.unavailable")
            : t("servers.liveMetricsPanel.every", {
                seconds: LIVE_METRICS_INTERVAL_MS / 1000,
              })}
        </span>
      </header>
      {server.status === "off" ? (
        <p className="text-fg-muted text-sm">
          {t("servers.liveMetricsPanel.theServerIsOff")}
        </p>
      ) : null}
      <LiveChart
        label={t("servers.liveMetricsPanel.cpuAllCores")}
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
          label={t("servers.liveMetricsPanel.networkIn")}
          points={series("netIn")}
          min={0}
          intervalMs={LIVE_METRICS_INTERVAL_MS}
          format={formatBytesPerSecond}
          markers={markers}
        />
        <LiveChart
          label={t("servers.liveMetricsPanel.networkOut")}
          tone="flare"
          points={series("netOut")}
          min={0}
          intervalMs={LIVE_METRICS_INTERVAL_MS}
          format={formatBytesPerSecond}
          markers={markers}
        />
      </div>
      {host && (host.memory.length > 0 || host.disk.length > 0) ? (
        <div className="grid gap-5 sm:grid-cols-2">
          {host.memory.length > 0 ? (
            <MemoryHistoryChart
              readings={host.memory}
              label={t("servers.liveMetricsPanel.memoryUsedLast24")}
              markers={markers}
            />
          ) : null}
          {host.disk.length > 0 ? (
            <DiskHistoryChart
              readings={host.disk}
              label={t("servers.liveMetricsPanel.diskUsedLast24")}
              markers={markers}
            />
          ) : null}
        </div>
      ) : null}
    </GlassPanel>
  );
}
