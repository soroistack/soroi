import type { MetricWindow } from "~/features/servers/servers";
import { useState, useTransition } from "react";
import { useT } from "~/features/i18n/use-t";
import { MetricsHistoryCharts } from "~/features/servers/components/MetricsHistoryCharts";
import {
  DEFAULT_METRIC_WINDOW,
  METRIC_WINDOW_KEYS,
  METRIC_WINDOWS,
} from "~/features/servers/servers";
import { Card } from "~/ui/Card";
import { cn } from "~/ui/class-names";
import { Tabs } from "~/ui/Tabs";

export function MetricsHistory({ serverId }: { serverId: string }) {
  const t = useT();
  const [range, setRange] = useState<MetricWindow>(DEFAULT_METRIC_WINDOW);
  // A window that is not loaded yet suspends. The transition keeps the old charts until it is.
  const [loading, startTransition] = useTransition();

  return (
    <Card title={t("servers.metricsHistory.history")}>
      <Tabs
        value={range}
        onValueChange={(next) => startTransition(() => setRange(next))}
        tabs={METRIC_WINDOW_KEYS.map((key) => ({
          value: key,
          label: METRIC_WINDOWS[key].label,
          content:
            key === range ? (
              <div
                className={cn("transition-opacity", loading && "opacity-60")}
              >
                <MetricsHistoryCharts serverId={serverId} range={key} />
              </div>
            ) : null,
        }))}
      />
    </Card>
  );
}
