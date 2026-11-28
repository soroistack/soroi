import type { DiskReading } from "~/features/servers/disk-history";
import type { ChartMarker } from "~/ui/chart-marker-layout";
import { diskChartOf } from "~/features/servers/disk-history";
import { formatMemoryGb } from "~/features/servers/format-metrics";
import { LiveChart } from "~/ui/LiveChart";

interface DiskHistoryChartProps {
  readings: readonly DiskReading[];
  label: string;
  markers?: readonly ChartMarker[];
}

export function DiskHistoryChart({
  readings,
  label,
  markers,
}: DiskHistoryChartProps) {
  const { points, capacityBytes } = diskChartOf(readings);
  return (
    <LiveChart
      label={label}
      unit="GB"
      tone="plasma"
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
