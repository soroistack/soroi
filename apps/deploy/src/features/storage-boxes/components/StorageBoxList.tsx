import type { StorageBoxRow } from "~/features/storage-boxes/storage-box-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Archive } from "lucide-react";
import { CreateStorageBoxDialog } from "~/features/storage-boxes/components/CreateStorageBoxDialog";
import { StorageBoxStatusBadge } from "~/features/storage-boxes/components/StorageBoxStatusBadge";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const column = createDataTableColumns<StorageBoxRow>();

const columns = column.columns([
  column.accessor("name", { header: "Name" }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => <StorageBoxStatusBadge status={info.getValue()} />,
  }),
  column.accessor("type", {
    header: "Type",
    cell: (info) => <Badge mono>{info.getValue().toUpperCase()}</Badge>,
  }),
  column.accessor("location", {
    header: "Location",
    meta: { mono: true, hideOnMobile: true },
  }),
  column.accessor("usedBytes", {
    header: "Used",
    meta: { mono: true, align: "end" },
    cell: (info) =>
      `${formatBytes(info.getValue())} of ${formatBytes(info.row.original.sizeBytes)}`,
  }),
  column.accessor("server", {
    header: "Host",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => info.getValue() ?? "",
  }),
]);

export function StorageBoxList() {
  const trpc = useTRPC();
  const { data: boxes } = useSuspenseQuery(
    trpc.storageBoxes.list.queryOptions(),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Storage boxes"
        description="Network storage for backups and files, over SFTP, rsync, Samba or WebDAV."
        meta={`${boxes.length} ${boxes.length === 1 ? "storage box" : "storage boxes"}`}
        actions={boxes.length > 0 ? <CreateStorageBoxDialog /> : undefined}
      />
      {boxes.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Archive}
            title="No storage boxes yet"
            description="Create one for off-server backups. Orbit shows its password once"
            action={<CreateStorageBoxDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="Storage boxes"
          columns={columns}
          data={boxes}
          getRowId={(box) => box.id}
          rowLink={(box) => ({
            to: "/storage-boxes/$storageBoxId",
            params: { storageBoxId: box.id },
          })}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
