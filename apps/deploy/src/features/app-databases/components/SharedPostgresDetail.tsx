import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useSubscription } from "@trpc/tanstack-react-query";
import { ArrowLeft } from "lucide-react";
import { instanceView } from "~/features/app-databases/app-database-status";
import { formatMb } from "~/features/app-databases/app-databases";
import { RestoredCopyCard } from "~/features/app-databases/components/RestoredCopyCard";
import { SharedBackupsCard } from "~/features/app-databases/components/SharedBackupsCard";
import { SharedDatabasesCard } from "~/features/app-databases/components/SharedDatabasesCard";
import { useNow } from "~/features/databases/components/use-now";
import { timeAgo } from "~/features/databases/database-status";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-fg-subtle text-xs">{label}</span>
      <span className="text-fg font-mono text-lg tabular-nums">{value}</span>
      {hint ? <span className="text-fg-muted text-xs">{hint}</span> : null}
    </div>
  );
}

// One server's shared Postgres: its databases, memory, backups and the restore-a-copy flow.
export function SharedPostgresDetail({ instanceId }: { instanceId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = trpc.appDatabases.get.queryOptions({ id: instanceId });
  const { data: detail } = useSuspenseQuery(options);
  useSubscription(
    trpc.appDatabases.watch.subscriptionOptions(
      { id: instanceId },
      {
        onData: (event) =>
          queryClient.setQueryData(options.queryKey, event.data),
      },
    ),
  );
  const view = instanceView(detail.status, detail.live?.up ?? null);
  const apps = detail.databases.flatMap((row) =>
    row.kind === "app" && row.app ? [row.app.name] : [],
  );
  const headroom = detail.headroom;
  const live = detail.live;
  const now = useNow();

  return (
    <div className="flex flex-col gap-6">
      <Link
        to="/databases"
        className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 self-start text-sm"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Databases
      </Link>
      <PageHeader
        title={detail.label}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <StatusDot status={view.dot} label={view.label} showLabel />
            <span>
              Postgres {detail.version} · used by{" "}
              {apps.length > 0 ? apps.join(", ") : "no apps yet"} · Free
            </span>
            {detail.server ? (
              <Link
                to="/servers/$serverId"
                params={{ serverId: detail.server.id }}
                className="hover:text-fg text-sm underline underline-offset-4"
              >
                Server {detail.server.name}
              </Link>
            ) : null}
          </span>
        }
      />
      {detail.statusMessage ? (
        <p className="border-danger/35 bg-danger/8 text-fg rounded-control border px-4 py-3 text-sm">
          {detail.statusMessage}
        </p>
      ) : null}

      <GlassPanel className="grid gap-5 p-4 sm:grid-cols-4 sm:p-5">
        <Stat
          label="Connections"
          value={live ? `${live.connections} / ${live.maxConnections}` : "—"}
        />
        <Stat
          label="Memory"
          value={
            live && live.memoryLimitBytes > 0
              ? `${formatBytes(live.memoryBytes)} / ${formatMb(detail.memoryMb)}`
              : `up to ${formatMb(detail.memoryMb)}`
          }
          hint={
            headroom
              ? `${formatMb(Math.max(0, headroom.freeMb))} of ${formatMb(headroom.totalMb)} stays free on the server`
              : undefined
          }
        />
        <Stat
          label="Last WAL archived"
          value={
            live?.lastArchivedAt
              ? timeAgo(live.lastArchivedAt, now)
              : detail.backupsOn
                ? "None yet"
                : "Off"
          }
          hint={
            live?.lastFailedArchiveAt &&
            (!live.lastArchivedAt ||
              live.lastFailedArchiveAt > live.lastArchivedAt)
              ? "Archiving failed. Dokkr retries."
              : undefined
          }
        />
        <Stat
          label="Databases"
          value={String(detail.databases.length)}
          hint={formatBytes(
            detail.databases.reduce(
              (sum, row) => sum + (row.sizeBytes ?? 0),
              0,
            ),
          )}
        />
      </GlassPanel>

      {headroom && !headroom.fits ? (
        <p className="border-flare/30 bg-flare/8 text-fg rounded-control border px-4 py-3 text-sm">
          The apps ({formatMb(headroom.appsMb)}), Postgres (
          {formatMb(headroom.postgresMb)}) and the system (
          {formatMb(headroom.systemMb)}) need more than the server's{" "}
          {formatMb(headroom.totalMb)}. Resize the server or move an app.
        </p>
      ) : null}

      <SharedDatabasesCard detail={detail} />
      {detail.restore && detail.restore.status !== "dropped" ? (
        <RestoredCopyCard detail={detail} />
      ) : null}
      <SharedBackupsCard detail={detail} />
    </div>
  );
}
