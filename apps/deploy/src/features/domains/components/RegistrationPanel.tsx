import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { formatCents } from "~/features/billing/format-money";
import { useDomainPayment } from "~/features/domains/components/use-domain-payment";
import { ICANN_EMAIL_NOTICE } from "~/features/domains/domains";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { GlassPanel } from "~/ui/GlassPanel";
import { Switch } from "~/ui/Switch";

const REGISTRARS = { porkbun: "Porkbun", inwx: "INWX" } as const;

function day(date: Date) {
  return date.toISOString().slice(0, 10);
}

// Registration facts of a domain bought in Orbit, next to its DNS records. Nothing for other domains.
export function RegistrationPanel({ zoneId }: { zoneId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: registration } = useSuspenseQuery(
    trpc.domains.registrationForZone.queryOptions({ zoneId }),
  );
  const pay = useDomainPayment();
  const reveal = useMutation(trpc.domains.revealAuthCode.mutationOptions());
  const [authCode, setAuthCode] = useState<string | null>(null);
  const change = usePlannedChange(trpc.domains, {
    beforeConfirm: pay,
    onExecuted: async ({ plan }) => {
      toast.success(`${plan.summary}: done.`);
      await queryClient.invalidateQueries({
        queryKey: trpc.domains.pathKey(),
      });
    },
  });
  if (!registration) return null;

  const suspended = registration.status === "suspended";
  return (
    <GlassPanel
      className="flex flex-col gap-4 p-5"
      aria-labelledby="registration-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="registration-heading"
          className="font-display text-lg font-medium tracking-tight"
        >
          Registration
        </h2>
        <Badge
          tone={
            suspended
              ? "danger"
              : registration.status === "expired"
                ? "flare"
                : "ion"
          }
        >
          {suspended
            ? "Suspended"
            : registration.status === "expired"
              ? "Expired"
              : "Registered in Orbit"}
        </Badge>
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div className="flex flex-col gap-0.5">
          <dt className="text-fg-muted">Registrar</dt>
          <dd className="text-fg">{REGISTRARS[registration.registrar]}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-fg-muted">Paid until</dt>
          <dd className="text-fg font-mono">{day(registration.expiresAt)}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-fg-muted">Renewal</dt>
          <dd className="text-fg font-mono">
            {formatCents(registration.renewalCents)}/yr
          </dd>
        </div>
      </dl>
      {registration.nameserversSetAt === null && !suspended ? (
        <Alert tone="info">
          The nameservers are not set at the registrar yet. Orbit tries again
          every hour.
        </Alert>
      ) : null}
      {registration.emailVerification ? (
        <p className="text-fg-subtle text-[0.8125rem]">{ICANN_EMAIL_NOTICE}</p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Switch
          label="Renew every year automatically"
          checked={registration.autoRenew}
          disabled={suspended || change.planning}
          onCheckedChange={(autoRenew) =>
            void change.start({
              operation: "domain.set_auto_renew",
              input: { registrationId: registration.id, autoRenew },
            })
          }
        />
        <div className="flex flex-wrap gap-2">
          {registration.authCodeAvailable ? (
            <Button
              variant="ghost"
              loading={reveal.isPending}
              onClick={() =>
                reveal
                  .mutateAsync({ registrationId: registration.id })
                  .then((answer) => setAuthCode(answer.authCode))
                  .catch((error: unknown) =>
                    toast.error(
                      error instanceof Error ? error.message : "Try again.",
                    ),
                  )
              }
            >
              Transfer code
            </Button>
          ) : null}
          <Button
            disabled={suspended || change.planning}
            onClick={() =>
              void change.start({
                operation: "domain.renew",
                input: { registrationId: registration.id },
              })
            }
          >
            Renew now
          </Button>
        </div>
      </div>
      {authCode ? (
        <div className="bg-raised/60 rounded-control flex items-center justify-between gap-2 px-3 py-2">
          <code className="text-fg font-mono text-sm">{authCode}</code>
          <CopyButton value={authCode} label="transfer code" />
        </div>
      ) : null}
      <PlanConfirmDialog
        change={change}
        confirmLabel={(plan) =>
          plan.cost.oneOffCents
            ? `Pay ${formatCents(plan.cost.oneOffCents)} + VAT and renew`
            : "Save"
        }
      />
    </GlassPanel>
  );
}
