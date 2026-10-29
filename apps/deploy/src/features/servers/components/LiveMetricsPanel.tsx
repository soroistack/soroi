import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useSubscription } from "@trpc/tanstack-react-query";
import {
  formatBytesPerSecond,
  formatPercent,
} from "~/features/servers/format-metrics";
import { LIVE_METRICS_INTERVAL_MS } from "~/features/servers/servers";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";
import { LiveChart } from "~/ui/LiveChart";

export function LiveMetricsPanel({ server }: { server: ServerDetailData }) {
  const trpc = useTRPC();
  const subscription = useSubscription(
    trpc.servers.liveMetrics.subscriptionOptions({ id: server.id }),
  );
  const points = subscription.data?.data ?? [];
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
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <LiveChart
          label="Network in"
          points={series("netIn")}
          min={0}
          intervalMs={LIVE_METRICS_INTERVAL_MS}
          format={formatBytesPerSecond}
        />
        <LiveChart
          label="Network out"
          tone="flare"
          points={series("netOut")}
          min={0}
          intervalMs={LIVE_METRICS_INTERVAL_MS}
          format={formatBytesPerSecond}
        />
      </div>
    </GlassPanel>
  );
}
