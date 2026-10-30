import type { SearchResult } from "~/features/domains/domain-types";
import type { ContactProblems } from "~/features/domains/domains";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { formatCents } from "~/features/billing/format-money";
import { DomainContactFields } from "~/features/domains/components/DomainContactFields";
import { PurchaseSteps } from "~/features/domains/components/PurchaseSteps";
import { useDomainPayment } from "~/features/domains/components/use-domain-payment";
import {
  contactFormValues,
  ICANN_EMAIL_NOTICE,
  NON_REFUNDABLE_NOTICE,
  validateContactForm,
} from "~/features/domains/domains";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { PlanCostTable } from "~/features/operations/components/PlanCostTable";
import { PlanEffects } from "~/features/operations/components/PlanEffects";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Checkbox } from "~/ui/Checkbox";
import { Dialog } from "~/ui/Dialog";
import { Switch } from "~/ui/Switch";

interface PurchaseResult {
  id: string;
  name: string;
  nameserversSet: boolean;
  emailVerification: boolean;
}

interface BuyDomainDialogProps {
  result: SearchResult;
  onClose: () => void;
}

// Owner details, price now and renewal, the non-refundable box, 3-D Secure, then progress.
export function BuyDomainDialog({ result, onClose }: BuyDomainDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: saved } = useSuspenseQuery(trpc.domains.contact.queryOptions());
  const { data: billing } = useSuspenseQuery(
    trpc.billing.overview.queryOptions(),
  );
  const saveContact = useMutation(trpc.domains.saveContact.mutationOptions());
  const pay = useDomainPayment();
  const navigate = useNavigate();
  const [values, setValues] = useState(() => contactFormValues(saved));
  const [problems, setProblems] = useState<ContactProblems>({});
  const [autoRenew, setAutoRenew] = useState(true);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bought, setBought] = useState<PurchaseResult | null>(null);
  const change = usePlannedChange(trpc.domains, {
    beforeConfirm: pay,
    onExecuted: async ({ result: executed }) => {
      setBought(executed as PurchaseResult);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: trpc.dns.list.queryKey() }),
        queryClient.invalidateQueries({ queryKey: trpc.domains.pathKey() }),
      ]);
    },
  });
  const hasCard = billing.card.status === "active";

  async function review() {
    setError(null);
    const checked = validateContactForm(values, [result.tld]);
    if (!checked.ok) {
      setProblems(checked.problems);
      return;
    }
    setProblems({});
    try {
      await saveContact.mutateAsync(checked.contact);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Try again.");
      return;
    }
    await change.start({
      operation: "domain.purchase",
      input: { domain: result.domain, autoRenew },
    });
  }

  async function buy() {
    setError(null);
    try {
      await change.run();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "The purchase failed.",
      );
    }
  }

  function close() {
    if (change.running) return;
    if (!bought) change.close();
    onClose();
  }

  const plan = change.planned;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      size="lg"
      title={bought ? `${bought.name} is yours` : `Buy ${result.domain}`}
      description={
        bought
          ? undefined
          : `${formatCents(result.priceCents ?? 0)} for the first year, then ${formatCents(result.renewalCents ?? 0)} a year, excl. VAT.`
      }
    >
      {bought ? (
        <div className="flex flex-col gap-4">
          <PurchaseSteps state="done" nameserversSet={bought.nameserversSet} />
          {bought.emailVerification ? (
            <Alert tone="info">
              Check your email to verify the domain. {ICANN_EMAIL_NOTICE}
            </Alert>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>
              Close
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                onClose();
                void navigate({
                  to: "/domains/$zoneId",
                  params: { zoneId: bought.id },
                });
              }}
            >
              Open domain
            </Button>
          </div>
        </div>
      ) : plan ? (
        <div className="flex flex-col gap-4">
          <PlanEffects plan={plan} />
          <PlanCostTable cost={plan.cost} />
          {change.running ? (
            <>
              <PurchaseSteps state="running" nameserversSet={false} />
              <ActionProgress planId={plan.id} />
            </>
          ) : null}
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="ghost"
              disabled={change.running}
              onClick={() => change.close()}
            >
              Back
            </Button>
            <Button
              variant="primary"
              loading={change.running}
              onClick={() => void buy()}
            >
              Pay {formatCents(plan.cost.oneOffCents ?? 0)} + VAT and buy
            </Button>
          </div>
        </div>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void review();
          }}
        >
          <DomainContactFields
            values={values}
            onChange={setValues}
            problems={problems}
            tlds={[result.tld]}
          />
          <Switch
            label="Renew every year automatically"
            checked={autoRenew}
            onCheckedChange={setAutoRenew}
          />
          <Checkbox
            label={NON_REFUNDABLE_NOTICE}
            checked={accepted}
            onCheckedChange={(checked) => setAccepted(checked)}
          />
          {!hasCard ? (
            <Alert>
              Add a card in{" "}
              <Link to="/billing" className="underline">
                Billing
              </Link>{" "}
              first. Orbit charges it once now.
            </Alert>
          ) : null}
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!accepted || !hasCard}
              loading={saveContact.isPending || change.planning}
            >
              Review purchase
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
