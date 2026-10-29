import type { NetworkRow } from "~/features/networks/network-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Network } from "lucide-react";
import { CreateNetworkDialog } from "~/features/networks/components/CreateNetworkDialog";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const column = createDataTableColumns<NetworkRow>();

const columns = column.columns([
  column.accessor("name", { header: "Name" }),
  column.accessor("ipRange", { header: "IP range", meta: { mono: true } }),
  column.accessor((network) => network.zones.join(", "), {
    id: "zones",
    header: "Zones",
    meta: { hideOnMobile: true },
    cell: (info) => (
      <span className="flex flex-wrap gap-1">
        {info.row.original.zones.map((zone) => (
          <Badge key={zone} mono>
            {zone}
          </Badge>
        ))}
      </span>
    ),
  }),
  column.accessor((network) => network.subnets.length, {
    id: "subnets",
    header: "Subnets",
    meta: { mono: true, align: "end", hideOnMobile: true },
  }),
  column.accessor((network) => network.servers.length, {
    id: "servers",
    header: "Servers",
    meta: { mono: true, align: "end" },
  }),
]);

export function NetworkList() {
  const trpc = useTRPC();
  const { data: networks } = useSuspenseQuery(
    trpc.networks.list.queryOptions(),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Networks"
        description="Private networks between your servers. Traffic stays off the public internet."
        meta={`${networks.length} ${networks.length === 1 ? "network" : "networks"}`}
        actions={networks.length > 0 ? <CreateNetworkDialog /> : undefined}
      />
      {networks.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Network}
            title="No networks yet"
            description="Create a private network, then attach servers in the same zone"
            action={<CreateNetworkDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="Networks"
          columns={columns}
          data={networks}
          getRowId={(network) => network.id}
          rowLink={(network) => ({
            to: "/networks/$networkId",
            params: { networkId: network.id },
          })}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
