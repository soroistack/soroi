import type { FirewallRow } from "~/features/firewalls/firewall-types";
import { useState } from "react";
import { ListFilter, matchesText } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ShieldHalf } from "lucide-react";
import { CreateFirewallDialog } from "~/features/firewalls/components/CreateFirewallDialog";
import { EgressGuardNote } from "~/features/firewalls/components/EgressGuardNote";
import { useTRPC } from "~/platform/trpc-client";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const column = createDataTableColumns<FirewallRow>();

const columns = column.columns([
  column.accessor("name", { header: "Name" }),
  column.accessor(
    (firewall) =>
      firewall.rules.filter((rule) => rule.direction === "in").length,
    {
      id: "inbound",
      header: "Inbound rules",
      meta: { mono: true, align: "end" },
    },
  ),
  column.accessor(
    (firewall) =>
      firewall.rules.filter((rule) => rule.direction === "out").length,
    {
      id: "outbound",
      header: "Outbound rules",
      meta: { mono: true, align: "end", hideOnMobile: true },
    },
  ),
  column.accessor((firewall) => firewall.servers.length, {
    id: "servers",
    header: "Servers",
    meta: { mono: true, align: "end" },
  }),
]);

export function FirewallList() {
  const trpc = useTRPC();
  const { data: firewalls } = useSuspenseQuery(
    trpc.firewalls.list.queryOptions(),
  );
  const [query, setQuery] = useState("");
  const shown = firewalls.filter((firewall) =>
    matchesText(query, firewall.name),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Firewalls"
        description="Rules for the traffic that reaches your servers."
        meta={`${firewalls.length} ${firewalls.length === 1 ? "firewall" : "firewalls"}`}
        actions={
          firewalls.length > 0 ? (
            <>
              <ListFilter
                value={query}
                onChange={setQuery}
                placeholder="Filter firewalls"
              />
              <CreateFirewallDialog />
            </>
          ) : undefined
        }
      />
      <EgressGuardNote />
      {firewalls.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={ShieldHalf}
            title="No firewalls yet"
            description="Create a firewall, then apply it to your servers"
            action={<CreateFirewallDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="Firewalls"
          columns={columns}
          data={shown}
          empty="No firewall matches the filter."
          getRowId={(firewall) => firewall.id}
          rowLink={(firewall) => ({
            to: "/firewalls/$firewallId",
            params: { firewallId: firewall.id },
          })}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
