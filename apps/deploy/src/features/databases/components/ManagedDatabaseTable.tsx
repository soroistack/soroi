import type { DatabaseListRow } from "~/features/databases/database-types";
import { formatCents } from "~/features/billing/format-money";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import {
  databaseKindLabel,
  databaseStatusView,
} from "~/features/databases/database-status";
import { findLocation } from "~/features/locations/locations";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { StatusDot } from "~/ui/StatusDot";

const column = createDataTableColumns<DatabaseListRow>();

function diskText(database: DatabaseListRow) {
  const total = `${database.volumeGb} GB`;
  if (database.diskUsedBytes === null) return total;
  return `${formatBytes(database.diskUsedBytes)} of ${total}`;
}

const columns = column.columns([
  column.accessor("name", { header: "Name" }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => {
      const view = databaseStatusView(info.getValue());
      return <StatusDot status={view.dot} label={view.label} />;
    },
  }),
  column.accessor(
    (database) => databaseKindLabel(database.version, database.serverType),
    {
      id: "kind",
      header: "Type",
      meta: { hideOnMobile: true },
    },
  ),
  column.accessor("location", {
    header: "Location",
    meta: { hideOnMobile: true },
    cell: (info) => findLocation(info.getValue())?.city ?? info.getValue(),
  }),
  column.accessor((database) => database.diskUsedBytes ?? 0, {
    id: "disk",
    header: "Used",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => diskText(info.row.original),
  }),
  column.accessor((database) => database.lastBackupAt?.getTime() ?? 0, {
    id: "lastBackup",
    header: "Last backup",
    meta: { hideOnMobile: true },
    cell: (info) => {
      const at = info.row.original.lastBackupAt;
      return at ? (
        <TimeAgo at={at} />
      ) : (
        <span className="text-fg-subtle">None yet</span>
      );
    },
  }),
  column.accessor((database) => database.monthlyCents ?? 0, {
    id: "price",
    header: "Per month",
    meta: { mono: true, align: "end" },
    cell: (info) => {
      const cents = info.row.original.monthlyCents;
      return cents === null ? "" : formatCents(cents);
    },
  }),
]);

export function ManagedDatabaseTable({
  databases,
}: {
  databases: DatabaseListRow[];
}) {
  return (
    <DataTable
      caption="Managed databases"
      columns={columns}
      data={databases}
      getRowId={(database) => database.id}
      rowLink={(database) => ({
        to: "/databases/$databaseId",
        params: { databaseId: database.id },
      })}
      initialSorting={[{ id: "name", desc: false }]}
    />
  );
}
