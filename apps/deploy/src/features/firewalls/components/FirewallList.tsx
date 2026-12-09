import type { FirewallRow } from "~/features/firewalls/firewall-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ShieldHalf } from "lucide-react";
import { CreateFirewallDialog } from "~/features/firewalls/components/CreateFirewallDialog";
import { EgressGuardNote } from "~/features/firewalls/components/EgressGuardNote";
import { useT } from "~/features/i18n/use-t";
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
  const t = useT();
  const trpc = useTRPC();
  const { data: firewalls } = useSuspenseQuery(
    trpc.firewalls.list.queryOptions(),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("firewalls.firewallList.firewalls")}
        description={t("firewalls.firewallList.rulesForTheTraffic")}
        meta={t("counts.firewalls", { count: firewalls.length })}
        actions={firewalls.length > 0 ? <CreateFirewallDialog /> : undefined}
      />
      <EgressGuardNote />
      {firewalls.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={ShieldHalf}
            title={t("firewalls.firewallList.noFirewallsYet")}
            description={t("firewalls.firewallList.createAFirewallThen")}
            action={<CreateFirewallDialog />}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption={t("firewalls.firewallList.firewalls")}
          columns={columns}
          data={firewalls}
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
