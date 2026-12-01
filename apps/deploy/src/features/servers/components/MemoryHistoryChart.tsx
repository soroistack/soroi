import type { MemoryReading } from "~/features/servers/host-history";
import type { ChartMarker } from "~/ui/chart-marker-layout";
import { formatMemoryGb } from "~/features/servers/format-metrics";
import { memoryChartOf } from "~/features/servers/host-history";
import { LiveChart } from "~/ui/LiveChart";

interface MemoryHistoryChartProps {
  readings: readonly MemoryReading[];
  label: string;
  markers?: readonly ChartMarker[];
}

export function MemoryHistoryChart({
  readings,
  label,
  markers,
}: MemoryHistoryChartProps) {
  const { points, capacityBytes } = memoryChartOf(readings);
  return (
    <LiveChart
      label={label}
      unit="GB"
      tone="flare"
      points={points}
      window={Math.max(2, points.length - 2)}
      min={0}
      max={capacityBytes ?? undefined}
      intervalMs={0}
      format={formatMemoryGb}
      markers={markers}
    />
  );
}
