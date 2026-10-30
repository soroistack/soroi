import type { OrderStatus } from "~/features/domains/domains";
import { Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import {
  TRANSFER_APPROVAL_NOTICE,
  transferSteps,
} from "~/features/domains/domains";
import { StepMarker } from "~/features/operations/components/StepMarker";

interface TransferProgressProps {
  domain: string;
  status: OrderStatus;
  failureReason: string | null;
  hostedInvoiceUrl: string | null;
  zoneId: string | null;
}

// Card charged → transfer requested → waiting for the old registrar → in Orbit.
export function TransferProgress({
  domain,
  status,
  failureReason,
  hostedInvoiceUrl,
  zoneId,
}: TransferProgressProps) {
  const steps = transferSteps(status);
  const failed = steps.some((step) => step.status === "failed");
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2" aria-label={`Transfer of ${domain}`}>
        {steps.map((step) => (
          <li key={step.key} className="flex items-center gap-3 text-sm">
            <StepMarker status={step.status} />
            <span
              className={step.status === "done" ? "text-fg" : "text-fg-muted"}
            >
              {step.label}
            </span>
          </li>
        ))}
      </ol>
      {failed ? (
        <p className="text-danger text-[0.8125rem]">
          {failureReason ?? "The transfer failed."}{" "}
          {status === "refund_failed"
            ? "Orbit refunds you by hand."
            : "Orbit refunded your payment."}
        </p>
      ) : status === "transfer_pending" ? (
        <p className="text-fg-muted text-[0.8125rem]">
          {TRANSFER_APPROVAL_NOTICE} Orbit checks every 30 minutes and points
          the domain at its DNS zone when the transfer completes.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem]">
        {zoneId && !failed ? (
          <Link
            to="/domains/$zoneId"
            params={{ zoneId }}
            className="text-fg-muted hover:text-ion underline-offset-2 hover:underline"
          >
            {status === "active" ? "Open domain" : "Add DNS records now"}
          </Link>
        ) : null}
        {hostedInvoiceUrl ? (
          <a
            href={hostedInvoiceUrl}
            target="_blank"
            rel="noreferrer"
            className="text-fg-muted hover:text-ion inline-flex items-center gap-1"
          >
            Invoice
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        ) : null}
      </div>
    </div>
  );
}
