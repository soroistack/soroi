import type { MetricWindow } from "~/features/servers/servers";
import { useState } from "react";
import { MetricsHistoryCharts } from "~/features/servers/components/MetricsHistoryCharts";
import { METRIC_WINDOW_KEYS, METRIC_WINDOWS } from "~/features/servers/servers";
import { Card } from "~/ui/Card";
import { Tabs } from "~/ui/Tabs";

export function MetricsHistory({ serverId }: { serverId: string }) {
  const [range, setRange] = useState<MetricWindow>("1h");

  return (
    <Card title="History">
      <Tabs
        value={range}
        onValueChange={setRange}
        tabs={METRIC_WINDOW_KEYS.map((key) => ({
          value: key,
          label: METRIC_WINDOWS[key].label,
          content:
            key === range ? (
              <MetricsHistoryCharts serverId={serverId} range={key} />
            ) : null,
        }))}
      />
    </Card>
  );
}
