import type { inferRouterOutputs } from "@trpc/server";
import type { DatabaseDetailData } from "~/features/databases/database-types";
import type { AppRouter } from "~/platform/root-router";
import { AddToDatabaseDialog } from "~/features/databases/components/AddToDatabaseDialog";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { Card } from "~/ui/Card";
import { GlassPanel } from "~/ui/GlassPanel";
import { LiveChart } from "~/ui/LiveChart";
import { NumberTicker } from "~/ui/NumberTicker";
import { ProgressBar } from "~/ui/ProgressBar";
import { Skeleton } from "~/ui/Skeleton";
import { useFormat } from "~/features/i18n/use-t";

type LiveEvent =
  inferRouterOutputs<AppRouter>["databases"]["liveMetrics"] extends AsyncIterable<
    infer Event
  >
    ? Event extends { data: infer Data }
      ? Data
      : never
    : never;

interface OverviewPanelProps {
  database: DatabaseDetailData;
  live: LiveEvent | null;
  liveFailed: boolean;
  // Connection counts of the heartbeats seen while the page is open.
  connectionHistory: readonly { t: number; v: number }[];
}

const INTERVAL_MS = 10_000;

export function OverviewPanel({
  database,
  live,
  liveFailed,
  connectionHistory: history,
}: OverviewPanelProps) {
  const format = useFormat();
  const t = useT();
  const now = useNow();
  const metrics = live?.metrics ?? null;

  if (!live) {
    return liveFailed ? (
      <p className="text-danger text-sm" role="alert">
        {t("databases.overviewPanel.liveMetricsAreUnavailable")}
      </p>
    ) : (
      <Skeleton className="h-64" />
    );
  }

  if (!metrics) {
    return (
      <GlassPanel className="p-4 sm:p-5">
        <p className="text-fg-muted text-sm">
          {t("databases.overviewPanel.metricsAppearWhenThe")}
        </p>
      </GlassPanel>
    );
  }

  const disk = metrics.disk;
  const diskPercent = disk ? (disk.usedBytes / disk.totalBytes) * 100 : 0;
  const { postgres } = metrics;
  const databases = [...postgres.databases].sort(
    (a, b) => b.sizeBytes - a.sizeBytes,
  );

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <GlassPanel
        brackets
        className="flex flex-col gap-5 p-4 sm:p-5 lg:col-span-2"
      >
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-fg text-base font-semibold">
            {t("databases.overviewPanel.live")}
          </h2>
          <span className="text-fg-subtle font-mono text-xs">
            {t("databases.overviewPanel.agentReport", {
              ago: format.ago(metrics.collectedAt, now),
            })}
          </span>
        </header>
        {live.cpu.length >= 2 ? (
          <LiveChart
            label={t("databases.overviewPanel.cpu")}
            unit="%"
            points={live.cpu}
            min={0}
            max={100}
            intervalMs={INTERVAL_MS}
          />
        ) : (
          <p className="text-fg-muted text-sm">
            {t("databases.overviewPanel.cpuShowsHereOnce")}
          </p>
        )}
        {history.length >= 2 ? (
          <LiveChart
            label={t("databases.overviewPanel.connections")}
            tone="flare"
            points={history}
            min={0}
            intervalMs={INTERVAL_MS}
            format={(value) => value.toFixed(0)}
          />
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="bg-raised/40 rounded-control flex flex-col gap-1 px-3 py-2.5">
            <span className="text-fg-muted text-sm">
              {t("databases.overviewPanel.connections")}
            </span>
            <span className="text-fg font-mono text-2xl tabular-nums">
              <NumberTicker value={postgres.connections} />
              <span className="text-fg-subtle text-sm">
                {t("databases.overviewPanel.of", {
                  maxConnections: postgres.maxConnections,
                })}
              </span>
            </span>
          </div>
          <div className="bg-raised/40 rounded-control flex flex-col gap-2 px-3 py-2.5">
            <span className="text-fg-muted flex justify-between text-sm">
              <span>{t("databases.overviewPanel.disk")}</span>
              <span className="text-fg font-mono tabular-nums">
                {disk
                  ? `${formatBytes(disk.usedBytes)} of ${formatBytes(disk.totalBytes)}`
                  : "—"}
              </span>
            </span>
            <ProgressBar
              label={t("databases.overviewPanel.diskUsed")}
              value={diskPercent}
              tone={
                diskPercent > 85 ? "danger" : diskPercent > 70 ? "flare" : "ion"
              }
            />
            {diskPercent > 85 ? (
              <span className="text-danger text-[0.8125rem]">
                {t("databases.overviewPanel.almostFullGrowThe")}
              </span>
            ) : null}
          </div>
        </div>
        {!postgres.up ? (
          <p className="text-danger text-sm" role="alert">
            {t("databases.overviewPanel.postgresIsNotAnswering")}
          </p>
        ) : null}
      </GlassPanel>
      <Card
        title={t("databases.overviewPanel.databases")}
        description={
          postgres.version ? `Postgres ${postgres.version}` : undefined
        }
        actions={<AddToDatabaseDialog database={database} />}
      >
        <ul className="divide-line flex flex-col divide-y">
          {databases.map((entry) => (
            <li
              key={entry.name}
              className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0"
            >
              <span className="text-fg font-mono text-sm">{entry.name}</span>
              <span className="text-fg-muted font-mono text-sm tabular-nums">
                {formatBytes(entry.sizeBytes)}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
