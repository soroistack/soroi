import type { StackOverview } from "~/features/apps/server/stack-overview";
import type { OrbitSelection } from "~/features/home/components/orbit-selection";
import { Link } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { databaseKindLabel } from "~/features/databases/database-status";
import { DokkrAppRow } from "~/features/dokkr-host/components/DokkrAppRow";
import {
  DOKKR_APP_ID,
  useDokkrApp,
} from "~/features/dokkr-host/components/use-dokkr-app";
import { FocusAppRow } from "~/features/home/components/FocusAppRow";
import { FocusSection } from "~/features/home/components/FocusSection";
import { setupDotStatus } from "~/features/home/home";
import { DISK_TONE_TEXT } from "~/features/servers/components/DiskUsageBar";
import { diskUsage } from "~/features/servers/disk-usage";
import { formatMemoryGb } from "~/features/servers/format-metrics";
import { SERVER_STATUS_LABELS } from "~/features/servers/servers";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";
import { IconButton } from "~/ui/IconButton";
import { StatusDot } from "~/ui/StatusDot";

type StackServer = StackOverview["servers"][number];

interface ServerFocusCardProps {
  server: StackServer;
  stack: StackOverview;
  selection: OrbitSelection;
  now: Date;
  deployingAppId: string | null;
  onDeploy: (appId: string) => void;
  onSelect: (next: OrbitSelection) => void;
  onClose: () => void;
}

function percent(value: number | null | undefined) {
  return value == null ? "–" : `${Math.round(value)}%`;
}

const ROW_LINK =
  "rounded-control hover:bg-raised/70 -mx-2 flex min-h-11 items-center justify-between gap-3 px-2 text-sm";

// What runs on one server, in rows large enough to read and tap.
export function ServerFocusCard({
  server,
  stack,
  selection,
  now,
  deployingAppId,
  onDeploy,
  onSelect,
  onClose,
}: ServerFocusCardProps) {
  const apps = stack.apps.filter((app) => app.server?.id === server.id);
  const dokkr = useDokkrApp();
  const dokkrHere = dokkr?.serverId === server.id ? dokkr : null;
  const appCount = apps.length + (dokkrHere ? 1 : 0);
  const disks = stack.volumes.filter((volume) => volume.serverId === server.id);
  const disk = diskUsage(server.appServer);
  const zones = stack.zones.filter((zone) =>
    zone.serverIds.includes(server.id),
  );
  const managed = stack.databases.filter((database) =>
    database.networks.some((net) => server.networks.includes(net)),
  );
  const shared = server.sharedPostgres;
  const dot = setupDotStatus("servers", server.status);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2
            id="orbit-focus-title"
            className="font-display text-fg truncate text-xl font-medium tracking-tight"
          >
            {server.name}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusDot
              status={dot}
              label={SERVER_STATUS_LABELS[server.status]}
            />
            <span className="text-fg-subtle font-mono text-xs">
              {server.serverType.name.toUpperCase()} · {server.location}
            </span>
            {server.monthlyCents === null ? null : (
              <span className="text-fg-subtle font-mono text-xs tabular-nums">
                {formatCents(server.monthlyCents)}/mo
              </span>
            )}
          </div>
        </div>
        <IconButton label="Close details" icon={<X />} onClick={onClose} />
      </div>

      <dl className="border-line grid grid-cols-4 gap-3 border-y py-3">
        <div className="flex flex-col gap-0.5">
          <dt className="text-fg-subtle text-xs">CPU</dt>
          <dd className="text-fg font-mono text-lg tabular-nums">
            {percent(server.appServer?.cpuPercent)}
          </dd>
          <dd className="text-fg-subtle font-mono text-xs">
            {server.serverType.cores} vCPU
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-fg-subtle text-xs">Memory</dt>
          <dd className="text-fg font-mono text-lg tabular-nums">
            {percent(server.appServer?.memoryPercent)}
          </dd>
          <dd className="text-fg-subtle font-mono text-xs">
            of {server.serverType.memoryGb} GB
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-fg-subtle text-xs">Disk</dt>
          <dd
            className={cn(
              "font-mono text-lg tabular-nums",
              disk && disk.tone !== "ok"
                ? DISK_TONE_TEXT[disk.tone]
                : "text-fg",
            )}
          >
            {percent(disk?.percent)}
          </dd>
          <dd className="text-fg-subtle font-mono text-xs">
            {disk ? `${formatMemoryGb(disk.freeBytes)} GB free` : "–"}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-fg-subtle text-xs">Apps</dt>
          <dd className="text-fg font-mono text-lg tabular-nums">{appCount}</dd>
          <dd className="text-fg-subtle font-mono text-xs">
            {disks.length > 0
              ? `${disks.length} extra ${disks.length === 1 ? "disk" : "disks"}`
              : "no extra disk"}
          </dd>
        </div>
      </dl>

      {appCount > 0 ? (
        <FocusSection title="Apps">
          <ul className="flex flex-col gap-2">
            {dokkrHere ? (
              <DokkrAppRow
                dokkr={dokkrHere}
                highlighted={selection.app === DOKKR_APP_ID}
                className={cn(
                  "rounded-control border-line border p-3",
                  selection.app === DOKKR_APP_ID && "border-ion/45 bg-ion/5",
                )}
              />
            ) : null}
            {apps.map((app) => (
              <FocusAppRow
                key={app.id}
                app={app}
                now={now}
                highlighted={selection.app === app.id}
                deploying={deployingAppId === app.id}
                onDeploy={() => onDeploy(app.id)}
              />
            ))}
          </ul>
        </FocusSection>
      ) : (
        <p className="text-fg-muted text-sm">
          No apps yet.{" "}
          <Link
            to="/apps/new"
            className="text-fg underline-offset-4 hover:underline"
          >
            Add an app
          </Link>
          .
        </p>
      )}

      {shared || managed.length > 0 ? (
        <FocusSection title="Databases">
          <ul className="flex flex-col">
            {shared ? (
              <li>
                <Link
                  to="/databases/shared/$instanceId"
                  params={{ instanceId: shared.id }}
                  className={ROW_LINK}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="text-fg">Shared Postgres</span>
                    <span className="text-fg-subtle truncate font-mono text-xs">
                      {shared.databases.length > 0
                        ? shared.databases.map((db) => db.name).join(", ")
                        : "No databases yet"}
                    </span>
                  </span>
                  <StatusDot
                    status={setupDotStatus("databases", shared.status)}
                    label={shared.status === "ready" ? "Running" : undefined}
                    className="shrink-0"
                  />
                </Link>
              </li>
            ) : null}
            {managed.map((database) => (
              <li key={database.id}>
                <button
                  type="button"
                  onClick={() => onSelect({ focus: database.id })}
                  className={`${ROW_LINK} w-full cursor-pointer text-left`}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="text-fg truncate">{database.name}</span>
                    <span className="text-fg-subtle font-mono text-xs">
                      {databaseKindLabel(database.version, database.serverType)}{" "}
                      · private network
                    </span>
                  </span>
                  <StatusDot
                    status={setupDotStatus("databases", database.status)}
                    className="shrink-0"
                  />
                </button>
              </li>
            ))}
          </ul>
        </FocusSection>
      ) : null}

      {disks.length > 0 ? (
        <FocusSection title="Extra disks">
          <ul className="flex flex-col">
            {disks.map((disk) => (
              <li key={disk.id}>
                <div className={ROW_LINK}>
                  <span className="text-fg truncate">{disk.name}</span>
                  <span className="text-fg-muted font-mono text-xs tabular-nums">
                    {disk.sizeGb} GB
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </FocusSection>
      ) : null}

      {zones.length > 0 ? (
        <FocusSection title="Domains pointing here">
          <ul className="flex flex-col">
            {zones.map((zone) => (
              <li key={zone.id}>
                <div className={ROW_LINK}>
                  <span className="text-fg truncate font-mono text-[0.8125rem]">
                    {zone.name}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </FocusSection>
      ) : null}

      {stack.storageBoxes.length > 0 ? (
        <FocusSection title="File storage">
          <ul className="flex flex-col">
            {stack.storageBoxes.map((box) => (
              <li key={box.id}>
                <div className={ROW_LINK}>
                  <span className="text-fg truncate">{box.name}</span>
                  <span className="text-fg-muted font-mono text-xs tabular-nums">
                    {formatBytes(box.usedBytes)} of {formatBytes(box.sizeBytes)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </FocusSection>
      ) : null}

      <Link
        to="/servers/$serverId"
        params={{ serverId: server.id }}
        className={buttonVariants({ variant: "secondary", size: "md" })}
      >
        Open server
        <ArrowRight />
      </Link>
    </div>
  );
}
