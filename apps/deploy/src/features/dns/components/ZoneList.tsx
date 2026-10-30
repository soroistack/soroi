import type { ReactNode } from "react";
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

type ZoneListRow = ZoneRow & { registration: string };

const column = createDataTableColumns<ZoneListRow>();

const columns = column.columns([
  column.accessor("name", { header: "Domain", meta: { mono: true } }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => <ZoneStatusBadge status={info.getValue()} />,
  }),
  column.accessor("registration", {
    header: "Registration",
    meta: { hideOnMobile: true },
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

// Domains bought in Orbit show when they renew or expire. Others were added by their owner.
function registrationText(
  registration:
    | { expiresAt: Date; autoRenew: boolean; status: string }
    | undefined,
) {
  if (!registration) return "Your own";
  const day = registration.expiresAt.toISOString().slice(0, 10);
  if (registration.status === "suspended") return "Suspended";
  if (registration.status === "expired") return `Expired ${day}`;
  return registration.autoRenew ? `Renews before ${day}` : `Expires ${day}`;
}

export function ZoneList({ search }: { search?: ReactNode }) {
  const trpc = useTRPC();
  const { data: zoneRows } = useSuspenseQuery(trpc.dns.list.queryOptions());
  const { data: registrations } = useSuspenseQuery(
    trpc.domains.registrations.queryOptions(),
  );
  const zones = zoneRows.map((zone) => ({
    ...zone,
    registration: registrationText(
      registrations.find((entry) => entry.zoneId === zone.id),
    ),
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Domains"
        description="Buy a domain, or bring one you own. Orbit hosts the DNS and points it at your servers."
        meta={`${zones.length} ${zones.length === 1 ? "domain" : "domains"}`}
        actions={<CreateZoneDialog variant="secondary" />}
      />
      {search}
      {zones.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Globe}
            title="No domains yet"
            description="Find one above, or add a domain you own and point its nameservers to Orbit"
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
