import type { IpActions } from "~/features/ips/components/IpTable";
import type { IpRow } from "~/features/ips/ip-types";
import { useMemo } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Waypoints } from "lucide-react";
import { toast } from "sonner";
import { CreateIpDialog } from "~/features/ips/components/CreateIpDialog";
import { IpTable } from "~/features/ips/components/IpTable";
import { PlanConfirmDialog } from "~/features/networks/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/networks/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";
import { Tabs } from "~/ui/Tabs";

const CONFIRM_LABELS: Record<string, string> = {
  "primary_ip.create": "Create primary IP",
  "floating_ip.create": "Create floating IP",
  "primary_ip.delete": "Delete IP",
  "floating_ip.delete": "Delete IP",
  "primary_ip.unassign": "Unassign IP",
  "floating_ip.unassign": "Unassign IP",
  "floating_ip.assign": "Move IP",
};

export function IpList() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.ips.list.queryOptions());
  const { data: prices } = useSuspenseQuery(trpc.ips.prices.queryOptions());
  const plan = useMutation(trpc.ips.plan.mutationOptions());
  const change = usePlannedChange({
    plan: plan.mutateAsync,
    onExecuted: async ({ plan: done }) => {
      toast.success(`${done.summary}: done.`);
      await queryClient.invalidateQueries({
        queryKey: trpc.ips.list.queryKey(),
      });
    },
  });
  const { start } = change;

  const actions = useMemo<IpActions>(
    () => ({
      assign: (ip, serverId) =>
        ip.kind === "primary"
          ? start({
              operation: "primary_ip.assign",
              input: { primaryIpId: ip.id, serverId },
            })
          : start({
              operation: "floating_ip.assign",
              input: { floatingIpId: ip.id, serverId },
            }),
      unassign: (ip) =>
        ip.kind === "primary"
          ? start({
              operation: "primary_ip.unassign",
              input: { primaryIpId: ip.id },
            })
          : start({
              operation: "floating_ip.unassign",
              input: { floatingIpId: ip.id },
            }),
      remove: (ip) =>
        ip.kind === "primary"
          ? start({
              operation: "primary_ip.delete",
              input: { primaryIpId: ip.id },
            })
          : start({
              operation: "floating_ip.delete",
              input: { floatingIpId: ip.id },
            }),
      setReverseDns: (ip, dnsPtr) =>
        ip.kind === "primary"
          ? start({
              operation: "primary_ip.setReverseDns",
              input: { primaryIpId: ip.id, dnsPtr },
            })
          : start({
              operation: "floating_ip.setReverseDns",
              input: { floatingIpId: ip.id, dnsPtr },
            }),
    }),
    [start],
  );

  const primary: IpRow[] = data.primary.map((ip) => ({
    ...ip,
    kind: "primary",
  }));
  const floating: IpRow[] = data.floating.map((ip) => ({
    ...ip,
    kind: "floating",
  }));
  const total = primary.length + floating.length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="IPs"
        description="Public addresses of your servers. Primary IPs stay in one location. Floating IPs move within a network zone."
        meta={`${total} ${total === 1 ? "address" : "addresses"}`}
        actions={
          <>
            <CreateIpDialog kind="floating" prices={prices} onCreate={start} />
            <CreateIpDialog
              kind="primary"
              prices={prices}
              variant="primary"
              onCreate={start}
            />
          </>
        }
      />
      <Tabs
        tabs={[
          {
            value: "primary",
            label: `Primary (${primary.length})`,
            content:
              primary.length === 0 ? (
                <GlassPanel>
                  <EmptyState
                    icon={Waypoints}
                    title="No primary IPs"
                    description="Servers get primary IPs at launch. You can also create one and assign it later"
                  />
                </GlassPanel>
              ) : (
                <IpTable
                  caption="Primary IPs"
                  rows={primary}
                  servers={data.servers}
                  actions={actions}
                />
              ),
          },
          {
            value: "floating",
            label: `Floating (${floating.length})`,
            content:
              floating.length === 0 ? (
                <GlassPanel>
                  <EmptyState
                    icon={Waypoints}
                    title="No floating IPs"
                    description="A floating IP moves between servers for failover"
                  />
                </GlassPanel>
              ) : (
                <IpTable
                  caption="Floating IPs"
                  rows={floating}
                  servers={data.servers}
                  actions={actions}
                />
              ),
          },
        ]}
      />
      {change.planned ? (
        <PlanConfirmDialog
          plan={change.planned}
          confirmLabel={CONFIRM_LABELS[change.planned.operation] ?? "Confirm"}
          onConfirm={change.run}
          onClose={change.close}
        />
      ) : null}
    </div>
  );
}
