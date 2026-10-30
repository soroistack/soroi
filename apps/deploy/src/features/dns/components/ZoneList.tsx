import type { ZoneRow } from "~/features/dns/dns-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Globe } from "lucide-react";
import { CreateZoneDialog } from "~/features/dns/components/CreateZoneDialog";
import { ZoneStatusBadge } from "~/features/dns/components/ZoneStatusBadge";
import { useTRPC } from "~/platform/trpc-client";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const column = createDataTableColumns<ZoneRow>();

const columns = column.columns([
  column.accessor("name", { header: "Domain", meta: { mono: true } }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => <ZoneStatusBadge status={info.getValue()} />,
  }),
  column.accessor("recordCount", {
    header: "Records",
    meta: { mono: true, align: "end" },
  }),
  column.accessor("ttl", {
    header: "Default TTL",
    meta: { mono: true, align: "end", hideOnMobile: true },
    cell: (info) => `${info.getValue()} s`,
  }),
]);

export function ZoneList() {
  const trpc = useTRPC();
  const { data: zones } = useSuspenseQuery(trpc.dns.list.queryOptions());

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Domains"
        description="Domains you own, served by Orbit's nameservers. Point them at your servers. Buying domains is coming."
        meta={`${zones.length} ${zones.length === 1 ? "domain" : "domains"}`}
        actions={zones.length > 0 ? <CreateZoneDialog /> : undefined}
      />
      {zones.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Globe}
            title="No domains yet"
            description="Add a domain you own, then point its nameservers to Orbit"
            action={<CreateZoneDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="DNS zones"
          columns={columns}
          data={zones}
          getRowId={(zone) => zone.id}
          rowLink={(zone) => ({
            to: "/domains/$zoneId",
            params: { zoneId: zone.id },
          })}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
