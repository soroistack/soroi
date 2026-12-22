import type { SharedPostgresRow } from "~/features/app-databases/server/service";
import { matchesText } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { instanceView } from "~/features/app-databases/app-database-status";
import { formatMb } from "~/features/app-databases/app-databases";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { findLocation } from "~/features/locations/locations";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { StatusDot } from "~/ui/StatusDot";

const column = createDataTableColumns<SharedPostgresRow>();

function usedByText(row: SharedPostgresRow) {
  return row.usedBy.length === 0
    ? "no apps yet"
    : row.usedBy.map((app) => app.name).join(", ");
}

const columns = column.columns([
  column.accessor((row) => row.serverName, {
    id: "name",
    header: "Name",
    cell: (info) => (
      <span className="flex min-w-0 flex-col">
        <span className="text-fg truncate">
          Postgres on {info.row.original.serverName}
        </span>
        <span className="text-fg-subtle truncate text-xs">
          used by {usedByText(info.row.original)}
        </span>
      </span>
    ),
  }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => {
      const view = instanceView(info.getValue(), info.row.original.up);
      return <StatusDot status={view.dot} label={view.label} />;
    },
  }),
  column.accessor((row) => row.version, {
    id: "kind",
    header: "Type",
    meta: { hideOnMobile: true },
    cell: (info) =>
      `Postgres ${info.getValue()} · ${formatMb(info.row.original.memoryMb)}`,
  }),
  column.accessor((row) => row.location ?? "", {
    id: "location",
    header: "Location",
    meta: { hideOnMobile: true },
    cell: (info) => findLocation(info.getValue())?.city ?? info.getValue(),
  }),
  column.accessor("sizeBytes", {
    header: "Used",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => formatBytes(info.getValue()),
  }),
  column.accessor((row) => row.lastBackupAt?.getTime() ?? 0, {
    id: "lastBackup",
    header: "Last backup",
    meta: { hideOnMobile: true },
    cell: (info) => {
      const row = info.row.original;
      if (!row.backupsOn) return <span className="text-fg-subtle">Off</span>;
      return row.lastBackupAt ? (
        <TimeAgo at={row.lastBackupAt} />
      ) : (
        <span className="text-fg-subtle">None yet</span>
      );
    },
  }),
  column.accessor(() => 0, {
    id: "price",
    header: "Per month",
    meta: { mono: true, align: "end" },
    cell: () => "Free",
  }),
]);

// The shared Postgres of each app server. Free: it runs on servers the workspace pays for.
export function SharedPostgresList({ query = "" }: { query?: string }) {
  const trpc = useTRPC();
  const { data: all } = useSuspenseQuery(trpc.appDatabases.list.queryOptions());
  const rows = all.filter((row) =>
    matchesText(query, row.serverName, row.location),
  );
  if (rows.length === 0) return null;
  return (
    <section
      className="flex flex-col gap-3"
      aria-label="Postgres on your app servers"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-fg text-base font-semibold">On your app servers</h2>
        <p className="text-fg-muted text-sm">
          One Postgres per server, shared by its apps. Each app has its own
          database and user.
        </p>
      </div>
      <DataTable
        caption="Postgres on app servers"
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        rowLink={(row) => ({
          to: "/databases/shared/$instanceId",
          params: { instanceId: row.id },
        })}
        initialSorting={[{ id: "name", desc: false }]}
      />
    </section>
  );
}
