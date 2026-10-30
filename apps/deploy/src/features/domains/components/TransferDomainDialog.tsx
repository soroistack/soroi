import type { ContactProblems, OrderStatus } from "~/features/domains/domains";
import { useRef, useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { formatCents } from "~/features/billing/format-money";
import { DomainContactFields } from "~/features/domains/components/DomainContactFields";
import { TransferProgress } from "~/features/domains/components/TransferProgress";
import { useDomainPayment } from "~/features/domains/components/use-domain-payment";
import {
  contactFormValues,
  TRANSFER_UNLOCK_NOTICE,
  transferAuthCode,
  transferDomainInput,
  validateContactForm,
} from "~/features/domains/domains";
import { PlanCostTable } from "~/features/operations/components/PlanCostTable";
import { PlanEffects } from "~/features/operations/components/PlanEffects";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

interface TransferResult {
  orderId: string;
  name: string;
  status: OrderStatus;
  zoneId: string | null;
}

interface TransferDomainDialogProps {
  initialDomain: string;
  onClose: () => void;
}

// Domain, auth code and owner details, then the price, payment (3-D Secure) and progress.
// The auth code goes to the server only with confirmTransfer, which runs the transfer.
export function TransferDomainDialog({
  initialDomain,
  onClose,
}: TransferDomainDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: saved } = useSuspenseQuery(trpc.domains.contact.queryOptions());
  const { data: billing } = useSuspenseQuery(
    trpc.billing.overview.queryOptions(),
  );
  const saveContact = useMutation(trpc.domains.saveContact.mutationOptions());
  const confirmTransfer = useMutation(
    trpc.domains.confirmTransfer.mutationOptions(),
  );
  const pay = useDomainPayment();
  const [domain, setDomain] = useState(initialDomain);
  const [authCode, setAuthCode] = useState("");
  const authCodeRef = useRef("");
  const [values, setValues] = useState(() => contactFormValues(saved));
  const [problems, setProblems] = useState<ContactProblems>({});
  const [fieldErrors, setFieldErrors] = useState<{
    domain?: string;
    authCode?: string;
  }>({});
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState<TransferResult | null>(null);
  const change = usePlannedChange(
    {
      plan: trpc.domains.plan,
      confirm: {
        mutationOptions: () => ({
          mutationFn: ({ planId }: { planId: string }) =>
            confirmTransfer.mutateAsync({
              planId,
              authCode: authCodeRef.current,
            }),
        }),
      },
    },
    {
      beforeConfirm: pay,
      onExecuted: async ({ result }) => {
        authCodeRef.current = "";
        setAuthCode("");
        setStarted(result as TransferResult);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.dns.list.queryKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.domains.pathKey() }),
          queryClient.invalidateQueries({
            queryKey: trpc.billing.overview.queryKey(),
          }),
        ]);
      },
    },
  );
  const hasCard = billing.card.status === "active";

  async function review() {
    setError(null);
    const parsedDomain = transferDomainInput.safeParse({
      domain: domain.trim().toLowerCase(),
    });
    const parsedCode = transferAuthCode.safeParse(authCode);
    setFieldErrors({
      domain: parsedDomain.success
        ? undefined
        : parsedDomain.error.issues[0]?.message,
      authCode: parsedCode.success
        ? undefined
        : parsedCode.error.issues[0]?.message,
    });
    if (!parsedDomain.success || !parsedCode.success) return;
    authCodeRef.current = parsedCode.data;
    const tld = parsedDomain.data.domain.split(".").at(-1) ?? "";
    const checked = validateContactForm(values, [tld]);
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
      operation: "domain.transfer_in",
      input: { domain: parsedDomain.data.domain },
    });
  }

  async function transfer() {
    setError(null);
    try {
      await change.run();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "The transfer failed.",
      );
    }
  }

  function close() {
    if (change.running) return;
    if (!started) change.close();
    authCodeRef.current = "";
    onClose();
  }

  const plan = change.planned;
  const tlds = [domain.split(".").at(-1) ?? ""];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      size="lg"
      title={
        started ? `Transfer of ${started.name} started` : "Transfer a domain"
      }
      description={
        started
          ? undefined
          : "Move a domain you own at another registrar to Orbit. The transfer adds one year."
      }
    >
      {started ? (
        <div className="flex flex-col gap-4">
          <TransferProgress
            domain={started.name}
            status={started.status}
            failureReason={null}
            hostedInvoiceUrl={null}
            zoneId={started.zoneId}
          />
          <div className="flex justify-end">
            <Button variant="primary" onClick={close}>
              Done
            </Button>
          </div>
        </div>
      ) : plan ? (
        <div className="flex flex-col gap-4">
          <PlanEffects plan={plan} />
          <PlanCostTable cost={plan.cost} />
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
              onClick={() => void transfer()}
            >
              Pay {formatCents(plan.cost.oneOffCents ?? 0)} + VAT and transfer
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
          <Alert tone="info">{TRANSFER_UNLOCK_NOTICE}</Alert>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Domain" error={fieldErrors.domain}>
              <Input
                mono
                placeholder="combobulator.app"
                autoComplete="off"
                spellCheck={false}
                value={domain}
                onChange={(event) => setDomain(event.target.value)}
              />
            </Field>
            <Field
              label="Auth code"
              hint="Also called EPP or transfer code. Orbit never stores it."
              error={fieldErrors.authCode}
            >
              <Input
                type="password"
                mono
                autoComplete="off"
                spellCheck={false}
                value={authCode}
                onChange={(event) => setAuthCode(event.target.value)}
              />
            </Field>
          </div>
          <DomainContactFields
            values={values}
            onChange={setValues}
            problems={problems}
            tlds={tlds}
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
              disabled={!hasCard}
              loading={saveContact.isPending || change.planning}
            >
              See the price
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
