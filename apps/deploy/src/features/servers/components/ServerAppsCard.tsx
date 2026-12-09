import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Database, Plus, Truck } from "lucide-react";
import { formatMb } from "~/features/app-databases/app-databases";
import { adviceView } from "~/features/apps/components/advice-view";
import { appStateView } from "~/features/apps/components/app-status";
import { UsageBars } from "~/features/apps/components/UsageBars";
import { DokkrAppRow } from "~/features/dokkr-host/components/DokkrAppRow";
import { useDokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { ResizeServerDialog } from "~/features/servers/components/ResizeServerDialog";
import { formatBytes } from "~/features/servers/format-metrics";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";
import { cn } from "~/ui/class-names";
import { StatusDot } from "~/ui/StatusDot";

const TONE_CLASSES = {
  flare: "border-flare/35 bg-flare/8",
  ion: "border-ion/30 bg-ion/6",
  neutral: "border-line-strong bg-raised/40",
} as const;

interface ServerAppsCardProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

// The apps that share this server, their load, and plain advice on when to grow.
export function ServerAppsCard({ server, onPlanStarted }: ServerAppsCardProps) {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.apps.serverSummary.queryOptions({ serverId: server.id }),
  );
  const dokkr = useDokkrApp();
  const dokkrHere = dokkr?.serverId === server.id ? dokkr : null;
  const appCount = data.apps.length + (dokkrHere ? 1 : 0);
  if (!data.appServer && appCount === 0) return null;

  const advice = data.appServer
    ? data.advice.map((entry) => adviceView(t, format, entry, data.apps))
    : [];
  const newApp = (
    <Link
      to="/apps/new"
      search={{ serverId: server.id }}
      className={buttonVariants({ size: "sm", variant: "secondary" })}
    >
      <Plus />
      {t("servers.serverAppsCard.newApp")}
    </Link>
  );

  return (
    <Card
      title={t("servers.serverAppsCard.title", { count: appCount })}
      description={
        data.appServer && data.totals.samples > 0
          ? t("servers.serverAppsCard.average", {
              cpu: Math.round(data.totals.cpuAvgPercent),
              memory: Math.round(data.totals.memoryAvgPercent),
            })
          : data.appServer
            ? t("servers.serverAppsCard.dockerHttpsAndThe")
            : undefined
      }
      actions={data.appServer ? newApp : undefined}
    >
      {advice.map((entry) => (
        <div
          key={entry.kind}
          className={cn(
            "rounded-control flex flex-col gap-3 border px-3 py-2.5",
            TONE_CLASSES[entry.tone],
          )}
        >
          <p className="text-fg text-sm">{entry.message}</p>
          {entry.upgrade || entry.move ? (
            <div className="flex flex-wrap gap-2">
              {entry.upgrade ? (
                <ResizeServerDialog
                  server={server}
                  onPlanStarted={onPlanStarted}
                  initialTarget={entry.upgrade.serverType}
                  trigger={
                    <Button size="sm" variant="secondary">
                      <ArrowUpRight />
                      {entry.upgrade.label}
                    </Button>
                  }
                />
              ) : null}
              {entry.move ? (
                <Link
                  to="/apps/new"
                  search={{ from: entry.move.appId }}
                  className={buttonVariants({ size: "sm", variant: "ghost" })}
                >
                  <Truck />
                  {entry.move.label}
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      ))}

      {data.appServer ? (
        <p className="text-fg-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Database aria-hidden className="text-fg-subtle size-4" />
          {data.postgres?.id ? (
            <Link
              to="/databases/shared/$instanceId"
              params={{ instanceId: data.postgres.id }}
              className="text-fg hover:text-ion"
            >
              {t("servers.serverAppsCard.sharedPostgresUpTo", {
                mb: formatMb(data.postgres.memoryMb),
              })}
            </Link>
          ) : (
            <span>{t("servers.serverAppsCard.noSharedPostgresYet")}</span>
          )}
          <span className="text-fg-subtle">
            {t("servers.serverAppsCard.appsUseTheSystem", {
              mb: formatMb(data.headroom.appsMb),
              mb2: formatMb(data.headroom.systemMb),
            })}
            {formatMb(Math.max(0, data.headroom.freeMb))}{" "}
            {t("servers.serverAppsCard.freeOf", {
              mb: formatMb(data.headroom.totalMb),
            })}
          </span>
        </p>
      ) : null}

      {appCount === 0 ? (
        <p className="text-fg-muted text-sm">
          {t("servers.serverAppsCard.noAppsHereYet")}
        </p>
      ) : (
        <ul className="divide-line flex flex-col divide-y">
          {dokkrHere ? (
            <DokkrAppRow
              dokkr={dokkrHere}
              className="py-3 first:pt-0 last:pb-0"
            />
          ) : null}
          {data.apps.map((app) => {
            const average =
              data.appServer && "average" in app ? app.average : null;
            return (
              <li
                key={app.id}
                className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] sm:items-center"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <Link
                    to="/apps/$appId"
                    params={{ appId: app.id }}
                    className="text-fg hover:text-ion truncate text-sm font-medium"
                  >
                    {app.name}
                  </Link>
                  <span className="flex flex-wrap items-center gap-x-3 text-xs">
                    <StatusDot
                      status={appStateView(app).dot}
                      label={t(appStateView(app).labelKey)}
                    />
                    {average ? (
                      <span className="text-fg-subtle font-mono tabular-nums">
                        {t("servers.serverAppsCard.n24HCpu", {
                          cpuAvgPercent: average.cpuAvgPercent,
                          bytes: formatBytes(average.memoryAvgBytes),
                        })}
                      </span>
                    ) : null}
                  </span>
                </div>
                <UsageBars live={app.live} />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
