import type { LoadBalancerRow } from "~/features/load-balancers/load-balancer-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Split } from "lucide-react";
import { CreateLoadBalancerDialog } from "~/features/load-balancers/components/CreateLoadBalancerDialog";
import {
  algorithmLabel,
  typeLabel,
} from "~/features/load-balancers/load-balancers";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const column = createDataTableColumns<LoadBalancerRow>();

const columns = column.columns([
  column.accessor("name", { header: "Name" }),
  column.accessor("ipv4", { header: "IPv4", meta: { mono: true } }),
  column.accessor("type", {
    header: "Type",
    cell: (info) => <Badge mono>{typeLabel(info.getValue())}</Badge>,
  }),
  column.accessor("location", {
    header: "Location",
    meta: { mono: true, hideOnMobile: true },
  }),
  column.accessor("algorithm", {
    header: "Algorithm",
    meta: { hideOnMobile: true },
    cell: (info) => algorithmLabel(info.getValue()),
  }),
  column.accessor((lb) => `${lb.healthyTargets}/${lb.targetCount}`, {
    id: "targets",
    header: "Healthy targets",
    meta: { mono: true, align: "end" },
  }),
  column.accessor("serviceCount", {
    header: "Services",
    meta: { mono: true, align: "end", hideOnMobile: true },
  }),
]);

export function LoadBalancerList() {
  const trpc = useTRPC();
  const { data: loadBalancers } = useSuspenseQuery(
    trpc.loadBalancers.list.queryOptions(),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Load balancers"
        description="Spread traffic over your servers with health checks and TLS termination."
        meta={`${loadBalancers.length} ${loadBalancers.length === 1 ? "load balancer" : "load balancers"}`}
        actions={
          loadBalancers.length > 0 ? <CreateLoadBalancerDialog /> : undefined
        }
      />
      {loadBalancers.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Split}
            title="No load balancers yet"
            description="Create one, add your servers as targets, then add a service for each port"
            action={<CreateLoadBalancerDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="Load balancers"
          columns={columns}
          data={loadBalancers}
          getRowId={(lb) => lb.id}
          rowLink={(lb) => ({
            to: "/load-balancers/$loadBalancerId",
            params: { loadBalancerId: lb.id },
          })}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
