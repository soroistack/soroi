import type { VolumeRow } from "~/features/volumes/volume-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { HardDrive } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { findLocation } from "~/features/locations/locations";
import { CreateVolumeDialog } from "~/features/volumes/components/CreateVolumeDialog";
import { VolumeStatusBadge } from "~/features/volumes/components/VolumeStatusBadge";
import { useTRPC } from "~/platform/trpc-client";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const column = createDataTableColumns<VolumeRow>();

const columns = column.columns([
  column.accessor("name", { header: "Name" }),
  column.accessor("sizeGb", {
    header: "Size",
    meta: { mono: true },
    cell: (info) => `${info.getValue()} GB`,
  }),
  column.accessor("location", {
    header: "Location",
    meta: { hideOnMobile: true },
    cell: (info) => findLocation(info.getValue())?.city ?? info.getValue(),
  }),
  column.accessor((volume) => volume.server?.name ?? "", {
    id: "server",
    header: "Server",
    cell: (info) => {
      const { server, attachedElsewhere } = info.row.original;
      if (server) return server.name;
      return (
        <span className="text-fg-subtle">
          {attachedElsewhere ? "Attached" : "Detached"}
        </span>
      );
    },
  }),
  column.accessor("status", {
    header: "Status",
    meta: { hideOnMobile: true },
    cell: (info) => <VolumeStatusBadge status={info.getValue()} />,
  }),
  column.accessor("monthlyCents", {
    header: "Per month",
    meta: { mono: true, align: "end", hideOnMobile: true },
    cell: (info) => {
      const cents = info.getValue();
      return cents === null ? "—" : formatCents(cents);
    },
  }),
]);

export function VolumeList() {
  const trpc = useTRPC();
  const { data: volumes } = useSuspenseQuery(trpc.volumes.list.queryOptions());
  const totalGb = volumes.reduce((sum, volume) => sum + volume.sizeGb, 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Volumes"
        description="Block storage for your servers. Each volume attaches to one server in its location."
        meta={`${volumes.length} ${volumes.length === 1 ? "volume" : "volumes"} · ${totalGb} GB`}
        actions={volumes.length > 0 ? <CreateVolumeDialog /> : undefined}
      />
      {volumes.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={HardDrive}
            title="No volumes yet"
            description="Add storage that outlives a server and moves between servers"
            action={<CreateVolumeDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="Volumes"
          columns={columns}
          data={volumes}
          getRowId={(volume) => volume.id}
          rowLink={(volume) => ({
            to: "/volumes/$volumeId",
            params: { volumeId: volume.id },
          })}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
