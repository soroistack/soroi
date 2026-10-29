import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Trash2, Unlink } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { AddSubnetDialog } from "~/features/networks/components/AddSubnetDialog";
import { AttachServerDialog } from "~/features/networks/components/AttachServerDialog";
import { NetworkTopology } from "~/features/networks/components/NetworkTopology";
import { PlanConfirmDialog } from "~/features/networks/components/PlanConfirmDialog";
import { RenameDialog } from "~/features/networks/components/RenameDialog";
import { usePlannedChange } from "~/features/networks/components/use-planned-change";
import { serverDotStatus } from "~/features/networks/server-status";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { GlassPanel } from "~/ui/GlassPanel";
import { IconButton } from "~/ui/IconButton";
import { listItem } from "~/ui/motion-presets";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";

const CONFIRM_LABELS: Record<string, string> = {
  "network.delete": "Delete network",
  "network.deleteSubnet": "Delete subnet",
  "network.detachServer": "Detach server",
};

export function NetworkDetail({ networkId }: { networkId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: network } = useSuspenseQuery(
    trpc.networks.get.queryOptions({ networkId }),
  );
  const plan = useMutation(trpc.networks.plan.mutationOptions());
  const change = usePlannedChange({
    plan: plan.mutateAsync,
    onExecuted: async ({ plan: done }) => {
      toast.success(`${done.summary}: done.`);
      if (done.operation === "network.delete") {
        await navigate({ to: "/networks" });
        queryClient.removeQueries({
          queryKey: trpc.networks.get.queryKey({ networkId }),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.networks.list.queryKey(),
        });
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.networks.pathKey(),
      });
    },
  });

  const subnetRanges = network.subnets.flatMap((subnet) =>
    subnet.ipRange ? [subnet.ipRange] : [],
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={network.name}
        description={
          <span className="font-mono tabular-nums">
            {network.ipRange}
            {network.zones.length > 0 ? ` · ${network.zones.join(", ")}` : ""}
          </span>
        }
        meta={`${network.servers.length} ${network.servers.length === 1 ? "server" : "servers"} attached`}
        actions={
          <>
            <RenameDialog
              noun="network"
              currentName={network.name}
              onRename={(name) =>
                change.start({
                  operation: "network.rename",
                  input: { networkId, name },
                })
              }
            />
            <Button
              variant="danger"
              disabled={change.planning}
              onClick={() =>
                void change.start({
                  operation: "network.delete",
                  input: { networkId },
                })
              }
            >
              <Trash2 />
              Delete network
            </Button>
          </>
        }
      />

      <GlassPanel brackets className="p-4 sm:p-5">
        <NetworkTopology network={network} />
      </GlassPanel>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="subnets-heading"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="subnets-heading"
            className="font-display text-lg font-medium tracking-tight"
          >
            Subnets
          </h2>
          <AddSubnetDialog
            networkRange={network.ipRange}
            subnetRanges={subnetRanges}
            onAdd={(input) =>
              change.start({
                operation: "network.addSubnet",
                input: { networkId, ...input },
              })
            }
          />
        </div>
        <GlassPanel>
          <ul className="divide-line divide-y">
            <AnimatePresence initial={false}>
              {network.subnets.map((subnet) => (
                <motion.li
                  key={subnet.ipRange ?? subnet.networkZone}
                  layout
                  variants={listItem}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 sm:px-5"
                >
                  <span className="text-fg min-w-36 font-mono text-sm tabular-nums">
                    {subnet.ipRange}
                  </span>
                  <Badge mono>{subnet.networkZone}</Badge>
                  <span className="text-fg-muted text-sm">
                    Gateway{" "}
                    <span className="font-mono tabular-nums">
                      {subnet.gateway}
                    </span>
                  </span>
                  <span className="text-fg-muted text-sm">
                    {subnet.serverIds.length}{" "}
                    {subnet.serverIds.length === 1 ? "server" : "servers"}
                  </span>
                  <IconButton
                    size="sm"
                    className="ml-auto"
                    label={`Delete subnet ${subnet.ipRange ?? ""}`}
                    icon={<Trash2 />}
                    disabled={change.planning || subnet.ipRange === null}
                    onClick={() => {
                      if (!subnet.ipRange) return;
                      void change.start({
                        operation: "network.deleteSubnet",
                        input: { networkId, ipRange: subnet.ipRange },
                      });
                    }}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
            {network.subnets.length === 0 ? (
              <li className="text-fg-muted px-5 py-4 text-sm">
                No subnets. Add one so servers can join.
              </li>
            ) : null}
          </ul>
        </GlassPanel>
      </section>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="servers-heading"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="servers-heading"
            className="font-display text-lg font-medium tracking-tight"
          >
            Attached servers
          </h2>
          <AttachServerDialog
            candidates={network.candidates}
            zones={network.zones}
            onAttach={(input) =>
              change.start({
                operation: "network.attachServer",
                input: { networkId, ...input },
              })
            }
          />
        </div>
        <GlassPanel>
          <ul className="divide-line divide-y">
            <AnimatePresence initial={false}>
              {network.servers.map((server) => (
                <motion.li
                  key={server.id}
                  layout
                  variants={listItem}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 sm:px-5"
                >
                  <span className="flex min-w-40 items-center gap-2">
                    <StatusDot status={serverDotStatus(server.status)} />
                    <Link
                      to="/servers/$serverId"
                      params={{ serverId: server.id }}
                      className="text-fg hover:text-ion text-sm transition-colors"
                    >
                      {server.name}
                    </Link>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="text-fg font-mono text-sm tabular-nums">
                      {server.privateIp}
                    </span>
                    <CopyButton value={server.privateIp} label="private IP" />
                  </span>
                  <span className="text-fg-muted font-mono text-sm">
                    {server.location}
                  </span>
                  <IconButton
                    size="sm"
                    className="ml-auto"
                    label={`Detach ${server.name}`}
                    icon={<Unlink />}
                    disabled={change.planning}
                    onClick={() =>
                      void change.start({
                        operation: "network.detachServer",
                        input: { networkId, serverId: server.id },
                      })
                    }
                  />
                </motion.li>
              ))}
            </AnimatePresence>
            {network.servers.length === 0 ? (
              <li className="text-fg-muted px-5 py-4 text-sm">
                No servers yet. Attach a server in{" "}
                {network.zones.join(" or ") || "a subnet's zone"}.
              </li>
            ) : null}
          </ul>
        </GlassPanel>
      </section>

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
