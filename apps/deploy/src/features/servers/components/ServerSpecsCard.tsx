import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useT } from "~/features/i18n/use-t";
import { BackupsToggle } from "~/features/servers/components/BackupsToggle";
import { DiskUsageBar } from "~/features/servers/components/DiskUsageBar";
import { diskUsage } from "~/features/servers/disk-usage";
import { useTRPC } from "~/platform/trpc-client";
import { Card } from "~/ui/Card";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

interface ServerSpecsCardProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function ServerSpecsCard({
  server,
  onPlanStarted,
}: ServerSpecsCardProps) {
  const t = useT();
  const trpc = useTRPC();
  const { data: summary } = useSuspenseQuery(
    trpc.apps.serverSummary.queryOptions({ serverId: server.id }),
  );
  // Only app servers run the agent that measures the disk.
  const disk = summary.appServer ? diskUsage(summary.live) : null;
  const type = server.serverType;
  const rows = [
    {
      label: t("servers.serverSpecsCard.type"),
      value: type.name.toUpperCase(),
      mono: true,
    },
    { label: "vCPU", value: String(type.cores), mono: true },
    {
      label: t("servers.serverSpecsCard.memory"),
      value: `${type.memoryGb} GB`,
      mono: true,
    },
    {
      label: t("servers.serverSpecsCard.disk"),
      value: `${server.primaryDiskGb} GB`,
      mono: true,
    },
    {
      label: t("servers.serverSpecsCard.architecture"),
      value: type.architecture === "arm" ? "Arm64" : "x86",
      mono: false,
    },
    {
      label: t("servers.serverSpecsCard.image"),
      value: server.image?.name ?? t("servers.serverSpecsCard.customImage"),
      mono: true,
    },
    {
      label: t("servers.serverSpecsCard.created"),
      value: `${dateFormat.format(server.createdAt)} UTC`,
      mono: true,
    },
  ];

  return (
    <Card title={t("servers.serverSpecsCard.specs")}>
      <dl className="flex flex-col gap-2 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4">
            <dt className="text-fg-subtle">{row.label}</dt>
            <dd
              className={
                row.mono ? "text-fg font-mono tabular-nums" : "text-fg"
              }
            >
              {row.value}
            </dd>
          </div>
        ))}
        {disk ? <DiskUsageBar usage={disk} className="mt-1" /> : null}
        <div className="border-line mt-1 flex items-center justify-between gap-4 border-t pt-3">
          <dt className="flex flex-col">
            <span className="text-fg">
              {t("servers.serverSpecsCard.dailyBackups")}
            </span>
            <span className="text-fg-subtle text-xs">
              {server.backupWindow
                ? t("servers.serverSpecsCard.window", {
                    window: server.backupWindow,
                  })
                : t("servers.serverSpecsCard.off")}
            </span>
          </dt>
          <dd>
            <BackupsToggle server={server} onPlanStarted={onPlanStarted} />
          </dd>
        </div>
      </dl>
    </Card>
  );
}
