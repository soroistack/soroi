import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSubscription } from "@trpc/tanstack-react-query";
import { usageBars } from "~/features/apps/components/app-status";
import { useT } from "~/features/i18n/use-t";
import { formatBytes, formatPercent } from "~/features/servers/format-metrics";
import { useTRPC } from "~/platform/trpc-client";
import { Card } from "~/ui/Card";
import { GlassPanel } from "~/ui/GlassPanel";
import { LiveChart } from "~/ui/LiveChart";

interface Point {
  t: number;
  v: number;
}

// The agent reports each app's CPU and memory with every heartbeat. The chart grows while the tab is open.
export function MetricsTab({ app }: { app: AppDetailData }) {
  const t = useT();
  const trpc = useTRPC();
  const first = usageBars(app.live);
  // t counts updates. The chart only needs it to grow.
  const [cpu, setCpu] = useState<Point[]>(() =>
    first ? [{ t: 0, v: first.cpuPercent }] : [],
  );
  const [memory, setMemory] = useState<Point[]>(() =>
    first ? [{ t: 0, v: first.memoryPercent }] : [],
  );
  const [latestBytes, setLatestBytes] = useState(app.live?.memoryBytes ?? null);
  useSubscription(
    trpc.apps.watchStack.subscriptionOptions(undefined, {
      onData: (event) => {
        const live = event.data.apps.find((entry) => entry.id === app.id)?.live;
        const bars = usageBars(live ?? null);
        if (!live || !bars) return;
        const next = (points: Point[], v: number) =>
          [...points, { t: (points.at(-1)?.t ?? 0) + 1, v }].slice(-60);
        setCpu((points) => next(points, bars.cpuPercent));
        setMemory((points) => next(points, bars.memoryPercent));
        setLatestBytes(live.memoryBytes);
      },
    }),
  );
  // client-query: the loader prefetched this for the Metrics tab. An app whose server is gone
  // has no summary, which a suspense query cannot skip.
  const summary = useQuery({
    ...trpc.apps.serverSummary.queryOptions({ serverId: app.server?.id ?? "" }),
    enabled: Boolean(app.server),
  });
  const average = summary.data?.appServer
    ? summary.data.apps.find((entry) => entry.id === app.id)?.average
    : null;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <GlassPanel className="flex flex-col gap-5 p-4 sm:p-5 lg:col-span-2">
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-fg text-base font-semibold">
            {t("apps.metricsTab.liveUsage")}
          </h2>
          <span className="text-fg-subtle font-mono text-xs">
            {t("apps.metricsTab.fromTheServerAgent")}
          </span>
        </header>
        <LiveChart
          label={t("apps.metricsTab.cpu100IsOne")}
          unit="%"
          points={cpu}
          min={0}
          max={100}
          intervalMs={5000}
          format={formatPercent}
        />
        <LiveChart
          label={
            app.settings.resourceMode === "auto"
              ? t("apps.metricsTab.memoryOfWhatThe")
              : t("apps.metricsTab.memoryOfLimit", {
                  limit: app.settings.memoryMb,
                })
          }
          unit="%"
          tone="flare"
          points={memory}
          min={0}
          max={100}
          intervalMs={5000}
          format={formatPercent}
        />
      </GlassPanel>
      <Card title={t("apps.metricsTab.last24Hours")}>
        <dl className="flex flex-col gap-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-fg-subtle">
              {t("apps.metricsTab.averageCpu")}
            </dt>
            <dd className="text-fg font-mono tabular-nums">
              {average ? `${average.cpuAvgPercent}%` : "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-fg-subtle">
              {t("apps.metricsTab.averageMemory")}
            </dt>
            <dd className="text-fg font-mono tabular-nums">
              {average ? formatBytes(average.memoryAvgBytes) : "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-fg-subtle">{t("apps.metricsTab.memoryNow")}</dt>
            <dd className="text-fg font-mono tabular-nums">
              {latestBytes !== null ? formatBytes(latestBytes) : "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-fg-subtle">
              {t("apps.metricsTab.imageOnDisk")}
            </dt>
            <dd className="text-fg font-mono tabular-nums">
              {app.live?.imageBytes != null
                ? formatBytes(app.live.imageBytes)
                : "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-fg-subtle">
              {t("apps.metricsTab.persistentData")}
            </dt>
            <dd className="text-fg font-mono tabular-nums">
              {app.live?.dataBytes != null
                ? formatBytes(app.live.dataBytes)
                : "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-fg-subtle">{t("apps.metricsTab.restarts")}</dt>
            <dd className="text-fg font-mono tabular-nums">
              {app.live?.restarts ?? "—"}
            </dd>
          </div>
        </dl>
        <p className="text-fg-subtle text-[0.8125rem]">
          {app.server
            ? t("apps.metricsTab.serverPageComparesOn", {
                name: app.server.name,
              })
            : t("apps.metricsTab.serverPageComparesAll")}
        </p>
      </Card>
    </div>
  );
}
