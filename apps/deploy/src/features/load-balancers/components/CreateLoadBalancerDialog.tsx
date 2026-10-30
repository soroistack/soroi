import type {
  Algorithm,
  LoadBalancerTypeName,
} from "~/features/load-balancers/load-balancers";
import type { LocationCode } from "~/features/locations/locations";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { formatCents } from "~/features/billing/format-money";
import {
  ALGORITHMS,
  algorithmLabel,
  LOAD_BALANCER_TYPES,
} from "~/features/load-balancers/load-balancers";
import { LOCATIONS } from "~/features/locations/locations";
import { resourceNameSchema } from "~/features/networks/networks";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

const NO_NETWORK = "none";

export function CreateLoadBalancerDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<LoadBalancerTypeName>("lb11");
  const [location, setLocation] = useState<LocationCode>("fsn1");
  const [algorithm, setAlgorithm] = useState<Algorithm>("round_robin");
  const [networkId, setNetworkId] = useState(NO_NETWORK);
  const [error, setError] = useState<string | null>(null);
  // client-query: dialog data. The trigger prefetches it on intent, so the dialog opens
  // filled. It loads here only when the click comes first.
  const prices = useQuery({
    ...trpc.loadBalancers.prices.queryOptions(),
    enabled: open,
  });
  const networks = useQuery({
    ...trpc.networks.list.queryOptions(),
    enabled: open,
  });
  const change = usePlannedChange(trpc.loadBalancers, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.loadBalancers.list.queryKey(),
      });
      const created = result as { id: string; name: string } | null;
      toast.success(`Load balancer "${created?.name ?? ""}" created.`);
      setOpen(false);
      if (created) {
        await navigate({
          to: "/load-balancers/$loadBalancerId",
          params: { loadBalancerId: created.id },
        });
      }
    },
  });

  const priceOf = (typeName: string, code: string) =>
    prices.data
      ?.find((entry) => entry.name === typeName)
      ?.prices.find((price) => price.location === code)?.monthlyCents ?? null;

  async function submit() {
    const parsed = resourceNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a name.");
      return;
    }
    setError(null);
    await change.start({
      operation: "load_balancer.create",
      input: {
        name: parsed.data,
        type,
        location,
        algorithm,
        networkId: networkId === NO_NETWORK ? undefined : networkId,
      },
    });
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setName("");
            setError(null);
          }
        }}
        trigger={
          <Button
            variant="primary"
            {...prefetchOnIntent(() => {
              void queryClient.prefetchQuery(
                trpc.loadBalancers.prices.queryOptions(),
              );
              void queryClient.prefetchQuery(trpc.networks.list.queryOptions());
            })}
          >
            <Plus />
            Create load balancer
          </Button>
        }
        title="Create load balancer"
        description="A public IPv4 and IPv6 that spreads traffic over your servers. Billed monthly, excl. VAT."
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field label="Name" error={error}>
            <Input
              autoComplete="off"
              placeholder="web-lb"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="Location">
            <Select
              items={LOCATIONS.map((entry) => ({
                value: entry.code,
                label: `${entry.city} (${entry.code})`,
              }))}
              value={location}
              onValueChange={setLocation}
            />
          </Field>
          <Field label="Type">
            <Select
              items={LOAD_BALANCER_TYPES.map((entry) => {
                const cents = priceOf(entry.name, location);
                return {
                  value: entry.name,
                  label: `${entry.label} · ${entry.services} services, ${entry.targets} targets`,
                  detail:
                    cents === null ? "no price" : `${formatCents(cents)}/mo`,
                  disabled: prices.data !== undefined && cents === null,
                };
              })}
              value={type}
              onValueChange={setType}
            />
          </Field>
          <Field label="Algorithm">
            <Select
              items={ALGORITHMS.map((entry) => ({
                value: entry,
                label: algorithmLabel(entry),
              }))}
              value={algorithm}
              onValueChange={setAlgorithm}
            />
          </Field>
          <Field
            label="Private network"
            hint="Optional. Lets the load balancer reach targets on their private IPs."
          >
            <Select
              items={[
                { value: NO_NETWORK, label: "None" },
                ...(networks.data ?? []).map((network) => ({
                  value: network.id,
                  label: network.name,
                  detail: network.ipRange,
                })),
              ]}
              value={networkId}
              onValueChange={setNetworkId}
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={change.planning}>
              Review price
            </Button>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Create load balancer" />
    </>
  );
}
