import type { StackOverview } from "~/features/apps/server/stack-overview";
import type { DokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import { Link } from "@tanstack/react-router";
import { Database } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { LoadGauge } from "~/features/home/components/LoadGauge";
import {
  appCardState,
  loadColor,
  loadWord,
  serverPressure,
} from "~/features/home/components/stack-health";
import { StackAppChip } from "~/features/home/components/StackAppChip";
import { setupDotStatus } from "~/features/home/home";
import { useT } from "~/features/i18n/use-t";
import { serverLoad } from "~/features/servers/server-load";
import { SERVER_STATUS_LABELS } from "~/features/servers/servers";
import { Meter } from "~/ui/Meter";
import { StatusDot } from "~/ui/StatusDot";
import { useFormat } from "~/features/i18n/use-t";

type StackServer = StackOverview["servers"][number];
type StackApp = StackOverview["apps"][number];

const DISK_TONES = { ok: "ion", warning: "flare", danger: "danger" } as const;

interface StackServerCardProps {
  server: StackServer;
  apps: readonly StackApp[];
  // Dokkr itself, when it runs on this server.
  dokkr: DokkrApp | null;
}

// The card's glow and edge take the color of the server's worst load, so a busy server
// stands out before anyone reads a number.
export function StackServerCard({ server, apps, dokkr }: StackServerCardProps) {
  const format = useFormat();
  const t = useT();
  const load = serverLoad(server.appServer, server.status);
  const pressure = load
    ? serverPressure({
        cpu: load.cpu.percent,
        memory: load.memory?.percent ?? null,
        disk: load.disk?.percent ?? null,
      })
    : null;
  const color = loadColor(pressure?.value ?? null);
  const appCount = apps.length + (dokkr ? 1 : 0);
  const meta = [
    server.serverType.name.toUpperCase(),
    `${server.serverType.cores} vCPU`,
    `${format.number(server.serverType.memoryGb)} GB`,
    server.monthlyCents === null
      ? null
      : t("common.perMonth", { price: format.money(server.monthlyCents) }),
  ].filter(Boolean);

  return (
    <article
      className="glass rounded-panel relative flex flex-col gap-5 overflow-hidden p-5 transition-[border-color] duration-300 max-sm:p-4"
      style={
        pressure
          ? {
              borderColor: `color-mix(in oklch, ${color} ${Math.round(18 + pressure.value / 2)}%, transparent)`,
            }
          : undefined
      }
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -left-16 size-72 rounded-full transition-opacity duration-300"
        style={{
          background: `radial-gradient(closest-side, ${color}, transparent)`,
          opacity: pressure ? 0.08 + pressure.value / 400 : 0,
        }}
      />
      <header className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-display text-fg truncate text-lg font-medium tracking-tight">
            <Link
              to="/servers/$serverId"
              params={{ serverId: server.id }}
              className="hover:text-ion rounded-panel transition-colors after:absolute after:inset-0"
            >
              {server.name}
            </Link>
          </h3>
          <p className="text-fg-subtle font-mono text-xs tabular-nums">
            {meta.join(" · ")}
          </p>
        </div>
        {pressure ? (
          <span
            className="shrink-0 text-sm font-medium transition-colors duration-300"
            style={{ color }}
          >
            {loadWord(t, pressure.value)}
          </span>
        ) : (
          <StatusDot
            status={setupDotStatus("servers", server.status)}
            label={SERVER_STATUS_LABELS[server.status] ?? server.status}
            className="shrink-0"
          />
        )}
      </header>

      <div className="relative grid grid-cols-[auto_1fr] items-center gap-5">
        <LoadGauge
          value={load?.cpu.percent ?? null}
          label={t("home.stackServerCard.cpuLabel", { server: server.name })}
          className="w-28"
        />
        <dl className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <dt className="text-fg-muted">
                {t("home.stackServerCard.memory")}
              </dt>
              <dd className="text-fg font-mono tabular-nums">
                {load?.memory ? `${Math.round(load.memory.percent)}%` : "–"}
              </dd>
            </div>
            <Meter
              value={load?.memory?.percent ?? 0}
              label={t("home.stackServerCard.memoryLabel", { server: server.name })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <dt className="text-fg-muted">
                {t("home.stackServerCard.disk")}
              </dt>
              <dd className="text-fg font-mono tabular-nums">
                {load?.disk ? `${Math.round(load.disk.percent)}%` : "–"}
              </dd>
            </div>
            <Meter
              value={load?.disk?.percent ?? 0}
              tone={load?.disk ? DISK_TONES[load.disk.tone] : undefined}
              label={t("home.stackServerCard.diskLabel", { server: server.name })}
            />
          </div>
        </dl>
      </div>

      <div className="relative flex flex-col gap-2">
        <p className="text-fg-subtle text-xs">
          {appCount === 0
            ? t("home.stackServerCard.noAppsYet")
            : t("counts.apps", { count: appCount })}
        </p>
        {appCount > 0 || server.sharedPostgres ? (
          <div className="flex flex-wrap gap-1.5">
            {dokkr ? (
              <StackAppChip
                name={t("home.stackServerCard.soroiDeploy")}
                state="live"
                memoryBytes={dokkr.memoryBytes}
                link={{
                  to: "/servers/$serverId",
                  params: { serverId: server.id },
                }}
              />
            ) : null}
            {apps.map((app) => (
              <StackAppChip
                key={app.id}
                name={app.name}
                state={appCardState(app)}
                memoryBytes={app.live?.memoryBytes ?? null}
                link={{ to: "/apps/$appId", params: { appId: app.id } }}
              />
            ))}
            {server.sharedPostgres ? (
              <Link
                to="/databases/shared/$instanceId"
                params={{ instanceId: server.sharedPostgres.id }}
                className="rounded-control border-line hover:border-line-strong hover:bg-raised text-fg-muted relative inline-flex h-8 items-center gap-2 border border-dashed px-2.5 text-sm transition-colors"
              >
                <Database aria-hidden className="text-flare size-3.5" />
                {t("home.stackServerCard.postgres")}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
