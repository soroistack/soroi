import type { ZoneDetailData } from "~/features/dns/dns-types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { GlassPanel } from "~/ui/GlassPanel";

// boughtInOrbit: Orbit set the nameservers at the registrar itself, so there is nothing to do.
export function NameserverPanel({
  zone,
  boughtInOrbit = false,
}: {
  zone: ZoneDetailData;
  boughtInOrbit?: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = useMutation(
    trpc.dns.refresh.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: trpc.dns.pathKey() });
        toast.success("Zone status refreshed.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const pending = zone.status === "pending_delegation";

  return (
    <GlassPanel brackets className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex max-w-[72ch] flex-col gap-1">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Nameservers
          </h2>
          <p className="text-fg-muted text-sm">
            {pending && boughtInOrbit
              ? `Orbit pointed ${zone.name} at these nameservers. The registry can take a few hours to publish them.`
              : pending
                ? `Set these nameservers at the registrar of ${zone.name}. The records go live once the registrar points to them. This can take up to 48 hours.`
                : `${zone.name} points to Orbit's nameservers. Record changes go live within minutes.`}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          loading={refresh.isPending}
          onClick={() => refresh.mutate({ zoneId: zone.id })}
        >
          <RefreshCw />
          Check again
        </Button>
      </div>
      <ul className="flex flex-col gap-2">
        {zone.nameservers.assigned.map((nameserver) => (
          <li
            key={nameserver}
            className="bg-raised/50 rounded-control flex items-center justify-between gap-3 px-3 py-2"
          >
            <span className="font-mono text-sm">
              {nameserver.replace(/\.$/, "")}
            </span>
            <CopyButton
              value={nameserver.replace(/\.$/, "")}
              label="nameserver"
            />
          </li>
        ))}
      </ul>
      {pending && zone.nameservers.delegated.length > 0 ? (
        <p className="text-fg-muted text-sm">
          The registrar now points to{" "}
          <span className="font-mono">
            {zone.nameservers.delegated.join(", ")}
          </span>
          .
        </p>
      ) : null}
    </GlassPanel>
  );
}
