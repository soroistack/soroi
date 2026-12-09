import type { MetricWindow } from "~/features/servers/servers";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useT } from "~/features/i18n/use-t";
import { DiskHistoryChart } from "~/features/servers/components/DiskHistoryChart";
import { MemoryHistoryChart } from "~/features/servers/components/MemoryHistoryChart";
import {
  formatBytesPerSecond,
  formatPercent,
} from "~/features/servers/format-metrics";
import { useTRPC } from "~/platform/trpc-client";
import { LiveChart } from "~/ui/LiveChart";

interface MetricsHistoryChartsProps {
  serverId: string;
  range: MetricWindow;
}

// The server page's loader fetches the default window. Other windows load when picked.
export function MetricsHistoryCharts({
  serverId,
  range,
}: MetricsHistoryChartsProps) {
  const t = useT();
  const trpc = useTRPC();
  const cpu = useSuspenseQuery(
    trpc.servers.metrics.queryOptions({
      id: serverId,
      type: "cpu",
      window: range,
    }),
  );
  const network = useSuspenseQuery(
    trpc.servers.metrics.queryOptions({
      id: serverId,
      type: "network",
      window: range,
    }),
  );
  const { data: markers } = useSuspenseQuery(
    trpc.servers.deployMarks.queryOptions({ id: serverId, window: range }),
  );
  const { data: host } = useSuspenseQuery(
    trpc.servers.hostHistory.queryOptions({ id: serverId, window: range }),
  );
  const points = (
    data: typeof cpu.data,
    key: string,
  ): { t: number; v: number }[] =>
    data.series.find((series) => series.key === key)?.points ?? [];
  const cpuPoints = points(cpu.data, "cpu");
  const inPoints = points(network.data, "netIn");
  const outPoints = points(network.data, "netOut");

  const unavailable = cpu.data.unavailable || network.data.unavailable;

  return (
    <div className="flex flex-col gap-5">
      {unavailable ? (
        <p className="text-danger text-sm" role="alert">
          {t("servers.metricsHistoryCharts.metricsAreUnavailableRight")}
        </p>
      ) : (
        <>
          <LiveChart
            label={t("servers.metricsHistoryCharts.cpuAllCores")}
            unit="%"
            points={cpuPoints}
            window={Math.max(2, cpuPoints.length - 2)}
            min={0}
            max={100}
            intervalMs={0}
            format={formatPercent}
            markers={markers}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <LiveChart
              label={t("servers.metricsHistoryCharts.networkIn")}
              points={inPoints}
              window={Math.max(2, inPoints.length - 2)}
              min={0}
              intervalMs={0}
              format={formatBytesPerSecond}
              markers={markers}
            />
            <LiveChart
              label={t("servers.metricsHistoryCharts.networkOut")}
              tone="flare"
              points={outPoints}
              window={Math.max(2, outPoints.length - 2)}
              min={0}
              intervalMs={0}
              format={formatBytesPerSecond}
              markers={markers}
            />
          </div>
        </>
      )}
      {host && (host.memory.length > 0 || host.disk.length > 0) ? (
        <div className="grid gap-5 sm:grid-cols-2">
          {host.memory.length > 0 ? (
            <MemoryHistoryChart
              readings={host.memory}
              label={t("servers.metricsHistoryCharts.memoryUsed")}
              markers={markers}
            />
          ) : null}
          {host.disk.length > 0 ? (
            <DiskHistoryChart
              readings={host.disk}
              label={t("servers.metricsHistoryCharts.diskUsed")}
              markers={markers}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
