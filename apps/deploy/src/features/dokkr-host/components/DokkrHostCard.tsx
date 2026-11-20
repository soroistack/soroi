import { useSuspenseQuery } from "@tanstack/react-query";
import { DatabaseBackup, ServerCog } from "lucide-react";
import { useNow } from "~/features/databases/components/use-now";
import { timeAgo } from "~/features/databases/database-status";
import { LiveUpdated } from "~/features/dokkr-host/components/LiveUpdated";
import { formatBytes } from "~/features/servers/format-metrics";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";
import { Meter } from "~/ui/Meter";

const REFRESH_MS = 5_000;

function formatUptime(seconds: number) {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  return days > 0 ? `${days} d ${hours} h` : `${hours} h`;
}

function formatDay(date: Date) {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function DokkrHostCard() {
  const trpc = useTRPC();
  const now = useNow();
  const { data: host, dataUpdatedAt } = useSuspenseQuery({
    ...trpc.dokkrHost.status.queryOptions(),
    refetchInterval: REFRESH_MS,
  });
  if (!host) return null;

  const memoryUsed = host.memory.totalBytes - host.memory.availableBytes;
  const diskUsed = host.disk.totalBytes - host.disk.freeBytes;
  const meters = [
    {
      label: "CPU",
      percent: host.cpuPercent,
      value: `${host.cpuPercent}%`,
      detail: `${host.cores} vCPU · load ${host.load.join(" ")}`,
    },
    {
      label: "Memory",
      percent: (memoryUsed / host.memory.totalBytes) * 100,
      value: formatBytes(memoryUsed),
      detail: `of ${formatBytes(host.memory.totalBytes)}`,
    },
    {
      label: "Disk",
      percent: (diskUsed / host.disk.totalBytes) * 100,
      value: formatBytes(diskUsed),
      detail: `of ${formatBytes(host.disk.totalBytes)}`,
    },
  ];
  const backup = host.backup;

  return (
    <section aria-labelledby="dokkr-host-heading">
      <GlassPanel className="flex flex-col gap-5 p-4 sm:p-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <ServerCog aria-hidden className="text-ion mt-0.5 size-5" />
            <div className="flex flex-col gap-0.5">
              <h2
                id="dokkr-host-heading"
                className="font-display text-fg text-lg font-medium tracking-tight"
              >
                Dokkr server
              </h2>
              <p className="text-fg-subtle font-mono text-xs">
                {host.hostname}
                {host.ipv4 ? ` · ${host.ipv4}` : ""} · up{" "}
                {formatUptime(host.uptimeSeconds)}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <LiveUpdated updatedAt={dataUpdatedAt} />
            <p className="text-fg-muted text-right text-sm">
              {host.build ? (
                <>
                  Running{" "}
                  <span className="text-fg font-mono">{host.build.commit}</span>
                  , deployed {timeAgo(host.build.deployedAt, now)}
                </>
              ) : (
                "Development build"
              )}
            </p>
          </div>
        </header>
        <dl className="grid gap-4 sm:grid-cols-3">
          {meters.map((meter) => (
            <div key={meter.label} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-fg-muted text-sm">{meter.label}</dt>
                <dd className="text-fg font-mono text-sm tabular-nums">
                  {meter.value}
                </dd>
              </div>
              <Meter value={meter.percent} label={meter.label} />
              <p className="text-fg-subtle font-mono text-xs">{meter.detail}</p>
            </div>
          ))}
        </dl>
        <p className="border-line text-fg-muted flex items-start gap-2 border-t pt-4 text-sm">
          <DatabaseBackup aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            {!backup ? (
              "No backup of Dokkr's own database yet. The first one runs within 15 minutes of a start."
            ) : backup.lastStatus === "failed" ? (
              <span className="text-danger">
                Last backup of Dokkr's database failed: {backup.lastError}
              </span>
            ) : backup.uploadedAt && backup.lockedUntil ? (
              <>
                Dokkr's database backup copied {timeAgo(backup.uploadedAt, now)}
                {backup.sizeBytes !== null
                  ? ` (${formatBytes(backup.sizeBytes)})`
                  : ""}
                , locked until {formatDay(backup.lockedUntil)}.
              </>
            ) : (
              "Backing up Dokkr's database now."
            )}
          </span>
        </p>
      </GlassPanel>
    </section>
  );
}
