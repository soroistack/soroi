import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { formatCents } from "~/features/billing/format-money";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Field } from "~/ui/Field";
import { GlassPanel } from "~/ui/GlassPanel";
import { Input } from "~/ui/Input";

const REGISTRARS = { porkbun: "Porkbun", inwx: "INWX" } as const;

interface SuspendTarget {
  id: string;
  name: string;
  workspaceId: string;
}

// Operators: registrar balances, the USD→EUR rate, and the abuse "suspend domain" action.
export function DomainOperatorPanel() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.domains.admin.overview.queryOptions());
  const setRate = useMutation(
    trpc.domains.admin.setUsdEurRate.mutationOptions(),
  );
  const suspend = useMutation(trpc.domains.admin.suspend.mutationOptions());
  const [rate, setRateText] = useState(
    data.usdEurOverride === null ? "" : String(data.usdEurOverride),
  );
  const [target, setTarget] = useState<SuspendTarget | null>(null);
  const [reason, setReason] = useState("");
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.domains.admin.overview.queryKey(),
    });

  return (
    <section
      aria-labelledby="domains-ops-heading"
      className="flex flex-col gap-4"
    >
      <h2
        id="domains-ops-heading"
        className="font-display text-lg font-medium tracking-tight"
      >
        Domains
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.balances.length === 0 ? (
          <GlassPanel className="text-fg-muted p-5 text-sm">
            No registrar balance checked yet. The hourly job reads it.
          </GlassPanel>
        ) : (
          data.balances.map((balance) => (
            <GlassPanel
              key={balance.registrar}
              className="flex flex-col gap-2 p-5"
            >
              <span className="text-fg-muted flex items-center justify-between text-sm">
                {REGISTRARS[balance.registrar]} balance
                {balance.lowSince ? <Badge tone="danger">Low</Badge> : null}
              </span>
              <span className="font-display text-[1.75rem] leading-none tabular-nums">
                {formatCents(balance.balanceEurCents)}
              </span>
              <span className="text-fg-subtle text-xs">
                {balance.balance.currency}{" "}
                {(balance.balance.cents / 100).toFixed(2)} · checked{" "}
                {balance.checkedAt.toISOString().slice(0, 16).replace("T", " ")}{" "}
                UTC
              </span>
            </GlassPanel>
          ))
        )}
        <GlassPanel className="flex flex-col gap-3 p-5">
          <span className="text-fg-muted text-sm">
            USD→EUR {data.usdEurRate} · markup {data.markupPct}% +{" "}
            {formatCents(data.fixedCents)}
          </span>
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const next = rate.trim() === "" ? null : Number(rate);
              setRate
                .mutateAsync({ rate: next })
                .then(() => {
                  toast.success("Rate saved.");
                  return refresh();
                })
                .catch((error: unknown) =>
                  toast.error(
                    error instanceof Error ? error.message : "Try again.",
                  ),
                );
            }}
          >
            <Field label="Rate override" hint="Empty uses USD_EUR_RATE.">
              <Input
                mono
                inputMode="decimal"
                value={rate}
                onChange={(event) => setRateText(event.target.value)}
              />
            </Field>
            <Button type="submit" loading={setRate.isPending}>
              Save
            </Button>
          </form>
        </GlassPanel>
      </div>
      {data.registrations.length > 0 ? (
        <GlassPanel className="p-2">
          <ul className="flex flex-col">
            {data.registrations.map((registration) => (
              <li
                key={registration.id}
                className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-3 py-2.5 text-sm last:border-b-0"
              >
                <span className="font-mono">{registration.name}</span>
                <span className="text-fg-muted">
                  {REGISTRARS[registration.registrar]} · until{" "}
                  {registration.expiresAt.toISOString().slice(0, 10)}
                </span>
                {registration.status === "suspended" ? (
                  <Badge tone="danger">Suspended</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() =>
                      setTarget({
                        id: registration.id,
                        name: registration.name,
                        workspaceId: registration.workspaceId,
                      })
                    }
                  >
                    Suspend
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </GlassPanel>
      ) : null}
      {target ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setTarget(null);
          }}
          title={`Suspend ${target.name}?`}
          description="Orbit deletes its DNS records so it stops resolving. The registration stays."
          confirmLabel="Suspend domain"
          confirmText={target.name}
          tone="danger"
          onConfirm={async () => {
            await suspend.mutateAsync({
              workspaceId: target.workspaceId,
              registrationId: target.id,
              reason: reason.trim() || "Abuse",
            });
            toast.success(`${target.name} suspended.`);
            setTarget(null);
            setReason("");
            await refresh();
          }}
        >
          <Field label="Reason" hint="Recorded in the audit log.">
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
