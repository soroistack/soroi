import type { Algorithm } from "~/features/load-balancers/load-balancers";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AddTargetDialog } from "~/features/load-balancers/components/AddTargetDialog";
import { ChangeTypeDialog } from "~/features/load-balancers/components/ChangeTypeDialog";
import { ServiceDialog } from "~/features/load-balancers/components/ServiceDialog";
import { ServiceList } from "~/features/load-balancers/components/ServiceList";
import { TargetList } from "~/features/load-balancers/components/TargetList";
import {
  ALGORITHMS,
  algorithmLabel,
  typeLabel,
} from "~/features/load-balancers/load-balancers";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { Field } from "~/ui/Field";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";
import { Select } from "~/ui/Select";

const CONFIRM_LABELS: Record<string, string> = {
  "load_balancer.delete": "Delete load balancer",
  "load_balancer.change_type": "Change type",
  "load_balancer.remove_target": "Remove server",
  "load_balancer.delete_service": "Delete service",
};

function formatTraffic(bytes: number) {
  return `${(bytes / 1024 ** 4).toFixed(bytes < 1024 ** 4 ? 3 : 1)} TB`;
}

export function LoadBalancerDetail({
  loadBalancerId,
}: {
  loadBalancerId: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: lb } = useSuspenseQuery(
    trpc.loadBalancers.get.queryOptions({ loadBalancerId }),
  );
  const change = usePlannedChange(trpc.loadBalancers, {
    onExecuted: async ({ plan }) => {
      toast.success(`${plan.summary}: done.`);
      if (plan.operation === "load_balancer.delete") {
        await navigate({ to: "/load-balancers" });
        queryClient.removeQueries({
          queryKey: trpc.loadBalancers.get.queryKey({ loadBalancerId }),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.loadBalancers.list.queryKey(),
        });
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.loadBalancers.pathKey(),
      });
    },
  });
  const start = change.start;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={lb.name}
        description={`${typeLabel(lb.type)} in ${lb.location}`}
        meta={`${lb.healthyTargets} of ${lb.targetCount} targets healthy`}
        actions={
          <>
            <ChangeTypeDialog
              current={lb.type}
              location={lb.location}
              onChange={(type) =>
                start({
                  operation: "load_balancer.change_type",
                  input: { loadBalancerId, type },
                })
              }
            />
            <Button
              variant="danger"
              disabled={change.planning}
              onClick={() =>
                void start({
                  operation: "load_balancer.delete",
                  input: { loadBalancerId },
                })
              }
            >
              <Trash2 />
              Delete load balancer
            </Button>
          </>
        }
      />

      <GlassPanel
        brackets
        className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4"
      >
        {[
          { label: "IPv4", value: lb.ipv4 },
          { label: "IPv6", value: lb.ipv6 },
        ].map((entry) => (
          <div key={entry.label} className="flex flex-col gap-1">
            <span className="text-fg-muted text-sm">{entry.label}</span>
            <span className="flex items-center gap-2 font-mono text-sm break-all">
              {entry.value ?? "none"}
              {entry.value ? (
                <CopyButton value={entry.value} label={entry.label} />
              ) : null}
            </span>
          </div>
        ))}
        <div className="flex flex-col gap-1">
          <span className="text-fg-muted text-sm">Traffic out this month</span>
          <span className="font-mono text-sm tabular-nums">
            {formatTraffic(lb.outgoingTrafficBytes ?? 0)} of{" "}
            {formatTraffic(lb.includedTrafficBytes)}
          </span>
        </div>
        <Field label="Algorithm">
          <Select
            items={ALGORITHMS.map((entry) => ({
              value: entry,
              label: algorithmLabel(entry),
            }))}
            value={lb.algorithm}
            disabled={change.planning}
            onValueChange={(algorithm: Algorithm) =>
              void start({
                operation: "load_balancer.change_algorithm",
                input: { loadBalancerId, algorithm },
              })
            }
          />
        </Field>
        {lb.networks.length > 0 ? (
          <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-4">
            <span className="text-fg-muted text-sm">Networks</span>
            <span className="font-mono text-sm">
              {lb.networks
                .map((network) => `${network.name} (${network.ip ?? "no IP"})`)
                .join(", ")}
            </span>
          </div>
        ) : null}
      </GlassPanel>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="services-heading"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="services-heading"
            className="font-display text-lg font-medium tracking-tight"
          >
            Services
          </h2>
          <ServiceDialog
            certificates={lb.certificateOptions}
            onSave={(service) =>
              start({
                operation: "load_balancer.add_service",
                input: { loadBalancerId, service },
              })
            }
            trigger={
              <Button variant="secondary">
                <Plus />
                Add service
              </Button>
            }
          />
        </div>
        <ServiceList
          services={lb.services}
          certificates={lb.certificateOptions}
          disabled={change.planning}
          onUpdate={(service) =>
            start({
              operation: "load_balancer.update_service",
              input: { loadBalancerId, service },
            })
          }
          onDelete={(listenPort) =>
            void start({
              operation: "load_balancer.delete_service",
              input: { loadBalancerId, listenPort },
            })
          }
        />
      </section>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="targets-heading"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="targets-heading"
            className="font-display text-lg font-medium tracking-tight"
          >
            Targets
          </h2>
          <AddTargetDialog
            candidates={lb.candidates}
            hasNetwork={lb.networks.length > 0}
            onAdd={(input) =>
              start({
                operation: "load_balancer.add_target",
                input: { loadBalancerId, ...input },
              })
            }
          />
        </div>
        <TargetList
          targets={lb.targets}
          disabled={change.planning}
          onRemove={(serverId) =>
            void start({
              operation: "load_balancer.remove_target",
              input: { loadBalancerId, serverId },
            })
          }
        />
      </section>

      <PlanConfirmDialog
        change={change}
        confirmLabel={(plan) => CONFIRM_LABELS[plan.operation] ?? "Save"}
      />
    </div>
  );
}
