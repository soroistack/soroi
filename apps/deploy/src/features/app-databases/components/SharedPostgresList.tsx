import type { SharedPostgresRow } from "~/features/app-databases/server/service";
import { useSuspenseQuery } from "@tanstack/react-query";
import { instanceView } from "~/features/app-databases/app-database-status";
import { formatMb } from "~/features/app-databases/app-databases";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { Msg } from "~/features/i18n/components/Msg";
import { useT } from "~/features/i18n/use-t";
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
    header: () => <Msg id="table.name" />,
    cell: (info) => (
      <span className="flex min-w-0 flex-col">
        <span className="text-fg truncate">
          <Msg
            id="appDatabases.sharedPostgresList.postgresOn"
            values={{ serverName: info.row.original.serverName }}
          />
        </span>
        <span className="text-fg-subtle truncate text-xs">
          <Msg
            id="appDatabases.sharedPostgresList.usedBy"
            values={{ usedByText: usedByText(info.row.original) }}
          />
        </span>
      </span>
    ),
  }),
  column.accessor("status", {
    header: () => <Msg id="table.status" />,
    cell: (info) => {
      const view = instanceView(info.getValue(), info.row.original.up);
      return <StatusDot status={view.dot} label={view.label} />;
    },
  }),
  column.accessor((row) => row.version, {
    id: "kind",
    header: () => <Msg id="table.type" />,
    meta: { hideOnMobile: true },
    cell: (info) => (
      <Msg
        id="appDatabases.sharedPostgresList.kind"
        values={{
          version: info.getValue(),
          memory: formatMb(info.row.original.memoryMb),
        }}
      />
    ),
  }),
  column.accessor((row) => row.location ?? "", {
    id: "location",
    header: () => <Msg id="table.location" />,
    meta: { hideOnMobile: true },
    cell: (info) => findLocation(info.getValue())?.city ?? info.getValue(),
  }),
  column.accessor("sizeBytes", {
    header: () => <Msg id="table.used" />,
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => formatBytes(info.getValue()),
  }),
  column.accessor((row) => row.lastBackupAt?.getTime() ?? 0, {
    id: "lastBackup",
    header: () => <Msg id="table.lastBackup" />,
    meta: { hideOnMobile: true },
    cell: (info) => {
      const row = info.row.original;
      if (!row.backupsOn)
        return (
          <span className="text-fg-subtle">
            <Msg id="appDatabases.sharedPostgresList.off" />
          </span>
        );
      return row.lastBackupAt ? (
        <TimeAgo at={row.lastBackupAt} />
      ) : (
        <span className="text-fg-subtle">
          <Msg id="appDatabases.sharedPostgresList.noneYet" />
        </span>
      );
    },
  }),
  column.accessor(() => 0, {
    id: "price",
    header: () => <Msg id="table.perMonth" />,
    meta: { mono: true, align: "end" },
    cell: () => "Free",
  }),
]);

// The shared Postgres of each app server. Free: it runs on servers the workspace pays for.
export function SharedPostgresList() {
  const t = useT();
  const trpc = useTRPC();
  const { data: rows } = useSuspenseQuery(
    trpc.appDatabases.list.queryOptions(),
  );
  if (rows.length === 0) return null;
  return (
    <section
      className="flex flex-col gap-3"
      aria-label={t("appDatabases.sharedPostgresList.postgresOnYourApp")}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-fg text-base font-semibold">
          {t("appDatabases.sharedPostgresList.onYourAppServers")}
        </h2>
        <p className="text-fg-muted text-sm">
          {t("appDatabases.sharedPostgresList.onePostgresPerServer")}
        </p>
      </div>
      <DataTable
        caption={t("appDatabases.sharedPostgresList.postgresOnAppServers")}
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
