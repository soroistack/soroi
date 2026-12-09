import type { DatabaseListRow } from "~/features/databases/database-types";
import type { Translate } from "~/features/i18n/translator";
import { useMemo } from "react";
import { formatCents } from "~/features/billing/format-money";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import {
  databaseKindLabel,
  databaseStatusView,
} from "~/features/databases/database-status";
import { Msg } from "~/features/i18n/components/Msg";
import { useT } from "~/features/i18n/use-t";
import { findLocation } from "~/features/locations/locations";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { StatusDot } from "~/ui/StatusDot";

const column = createDataTableColumns<DatabaseListRow>();

function diskText(database: DatabaseListRow) {
  const total = (
    <Msg id="databases.disk.gb" values={{ gb: database.volumeGb }} />
  );
  if (database.diskUsedBytes === null) return total;
  return (
    <Msg
      id="databases.disk.usedOf"
      values={{
        used: formatBytes(database.diskUsedBytes),
        total: database.volumeGb,
      }}
    />
  );
}

function tableColumns(t: Translate) {
  return column.columns([
    column.accessor("name", { header: t("table.name") }),
    column.accessor("status", {
      header: t("table.status"),
      cell: (info) => {
        const view = databaseStatusView(info.getValue());
        return <StatusDot status={view.dot} label={t(view.labelKey)} />;
      },
    }),
    column.accessor(
      (database) => databaseKindLabel(t, database.version, database.serverType),
      {
        id: "kind",
        header: t("table.type"),
        meta: { hideOnMobile: true },
      },
    ),
    column.accessor("location", {
      header: t("table.location"),
      meta: { hideOnMobile: true },
      cell: (info) => findLocation(info.getValue())?.city ?? info.getValue(),
    }),
    column.accessor((database) => database.diskUsedBytes ?? 0, {
      id: "disk",
      header: t("table.used"),
      meta: { mono: true, hideOnMobile: true },
      cell: (info) => diskText(info.row.original),
    }),
    column.accessor((database) => database.lastBackupAt?.getTime() ?? 0, {
      id: "lastBackup",
      header: t("table.lastBackup"),
      meta: { hideOnMobile: true },
      cell: (info) => {
        const at = info.row.original.lastBackupAt;
        return at ? (
          <TimeAgo at={at} />
        ) : (
          <span className="text-fg-subtle">
            <Msg id="databases.managedDatabaseTable.noneYet" />
          </span>
        );
      },
    }),
    column.accessor((database) => database.monthlyCents ?? 0, {
      id: "price",
      header: t("table.perMonth"),
      meta: { mono: true, align: "end" },
      cell: (info) => {
        const cents = info.row.original.monthlyCents;
        return cents === null ? "" : formatCents(cents);
      },
    }),
  ]);
}

export function ManagedDatabaseTable({
  databases,
}: {
  databases: DatabaseListRow[];
}) {
  const t = useT();
  const columns = useMemo(() => tableColumns(t), [t]);
  return (
    <DataTable
      caption={t("databases.managedDatabaseTable.managedDatabases")}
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
