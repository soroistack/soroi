import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { ConvertBackupButton } from "~/features/snapshots/components/ConvertBackupButton";
import { CreateSnapshotDialog } from "~/features/snapshots/components/CreateSnapshotDialog";
import { DeleteSnapshotButton } from "~/features/snapshots/components/DeleteSnapshotButton";
import { ImageStatusBadge } from "~/features/snapshots/components/ImageStatusBadge";
import { RenameSnapshotDialog } from "~/features/snapshots/components/RenameSnapshotDialog";
import { RestoreSnapshotDialog } from "~/features/snapshots/components/RestoreSnapshotDialog";
import { useTRPC } from "~/platform/trpc-client";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const createdFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function sizeLabel(image: SnapshotRow) {
  return image.imageSizeGb === null
    ? "—"
    : `${image.imageSizeGb.toFixed(2)} GB`;
}

const column = createDataTableColumns<SnapshotRow>();

const snapshotColumns = column.columns([
  column.accessor("description", { header: "Description" }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => <ImageStatusBadge status={info.getValue()} />,
  }),
  column.accessor("imageSizeGb", {
    header: "Size",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => sizeLabel(info.row.original),
  }),
  column.accessor("createdAt", {
    header: "Taken (UTC)",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => createdFormat.format(new Date(info.getValue())),
  }),
  column.accessor("monthlyCents", {
    header: "Per month",
    meta: { mono: true, align: "end", hideOnMobile: true },
    cell: (info) => {
      const cents = info.getValue();
      return cents === null ? "—" : formatCents(cents);
    },
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    meta: { align: "end" },
    cell: (info) => (
      <div className="flex justify-end gap-1">
        <RestoreSnapshotDialog snapshot={info.row.original} />
        <RenameSnapshotDialog snapshot={info.row.original} />
        <DeleteSnapshotButton snapshot={info.row.original} />
      </div>
    ),
  }),
]);

const backupColumns = column.columns([
  column.accessor("description", { header: "Backup" }),
  column.accessor((backup) => backup.server?.name ?? "", {
    id: "server",
    header: "Server",
  }),
  column.accessor("imageSizeGb", {
    header: "Size",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => sizeLabel(info.row.original),
  }),
  column.accessor("createdAt", {
    header: "Taken (UTC)",
    meta: { mono: true },
    cell: (info) => createdFormat.format(new Date(info.getValue())),
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    meta: { align: "end" },
    cell: (info) => <ConvertBackupButton backup={info.row.original} />,
  }),
]);

export function SnapshotList() {
  const trpc = useTRPC();
  const {
    data: { snapshots, backups },
  } = useSuspenseQuery(trpc.snapshots.list.queryOptions());

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Snapshots"
        description="Full disk copies of your servers. Rebuild a server from one at any time."
        meta={`${snapshots.length} ${snapshots.length === 1 ? "snapshot" : "snapshots"}`}
        actions={snapshots.length > 0 ? <CreateSnapshotDialog /> : undefined}
      />
      {snapshots.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Camera}
            title="No snapshots yet"
            description="Take one before a risky change, then restore if it goes wrong"
            action={<CreateSnapshotDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="Snapshots"
          columns={snapshotColumns}
          data={snapshots}
          getRowId={(snapshot) => snapshot.id}
        />
      )}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-fg text-base font-semibold">Backups</h2>
          <p className="text-fg-muted text-sm">
            Daily copies of servers with backups on. The 7 newest are kept. Keep
            one as a snapshot to hold it longer.
          </p>
        </div>
        {backups.length === 0 ? (
          <GlassPanel>
            <EmptyState
              title="No backups"
              description="Turn on backups for a server to see them here"
            />
          </GlassPanel>
        ) : (
          <DataTable
            caption="Backups"
            columns={backupColumns}
            data={backups}
            getRowId={(backup) => backup.id}
          />
        )}
      </section>
    </div>
  );
}
