import type { MetricWindow } from "~/features/servers/servers";
import { useQuery } from "@tanstack/react-query";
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

// Metrics are client-only live data, so they load after the page and show a shimmer meanwhile.
export function MetricsHistoryCharts({
  serverId,
  range,
}: MetricsHistoryChartsProps) {
  const trpc = useTRPC();
  const cpu = useQuery(
    trpc.servers.metrics.queryOptions({
      id: serverId,
      type: "cpu",
      window: range,
    }),
  );
  const network = useQuery(
    trpc.servers.metrics.queryOptions({
      id: serverId,
      type: "network",
      window: range,
    }),
  );
  const points = (
    data: typeof cpu.data,
    key: string,
  ): { t: number; v: number }[] =>
    data?.series.find((series) => series.key === key)?.points ?? [];
  const cpuPoints = points(cpu.data, "cpu");
  const inPoints = points(network.data, "netIn");
  const outPoints = points(network.data, "netOut");

  if (cpu.error ?? network.error) {
    return (
      <p className="text-danger text-sm" role="alert">
        Metrics are unavailable right now. Try again in a minute.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <LiveChart
        label="CPU, all cores"
        unit="%"
        points={cpuPoints}
        window={Math.max(2, cpuPoints.length - 2)}
        min={0}
        max={100}
        intervalMs={0}
        format={formatPercent}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <LiveChart
          label="Network in"
          points={inPoints}
          window={Math.max(2, inPoints.length - 2)}
          min={0}
          intervalMs={0}
          format={formatBytesPerSecond}
        />
        <LiveChart
          label="Network out"
          tone="flare"
          points={outPoints}
          window={Math.max(2, outPoints.length - 2)}
          min={0}
          intervalMs={0}
          format={formatBytesPerSecond}
        />
      </div>
    </div>
  );
}
