import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRightLeft } from "lucide-react";
import { TransferDomainDialog } from "~/features/domains/components/TransferDomainDialog";
import { TransferProgress } from "~/features/domains/components/TransferProgress";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";

// "Transfer a domain you own": opens the transfer dialog and shows transfers under way.
// ?transfer=<domain> (the transfer_domain MCP tool's link) opens the dialog for that domain.
export function TransferDomainPanel({
  initialDomain,
}: {
  initialDomain?: string;
}) {
  const trpc = useTRPC();
  const { data: transfers } = useSuspenseQuery(
    trpc.domains.transfers.queryOptions(),
  );
  const [open, setOpen] = useState(Boolean(initialDomain));

  return (
    <GlassPanel
      className="flex flex-col gap-4 p-5 sm:p-6"
      aria-labelledby="transfer-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="transfer-heading"
            className="font-display text-xl font-medium tracking-tight"
          >
            Transfer a domain you own
          </h2>
          <p className="text-fg-muted text-sm">
            Move a domain from another registrar to Orbit. You pay once for the
            transfer, which adds a year. Orbit hosts its DNS and renews it.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <ArrowRightLeft />
          Transfer a domain
        </Button>
      </div>
      {transfers.length > 0 ? (
        <ul aria-label="Transfers" className="flex flex-col">
          {transfers.map((transfer) => (
            <li
              key={transfer.id}
              className="border-line flex flex-col gap-3 border-t py-4 first:border-t-0 first:pt-0 sm:flex-row sm:gap-8"
            >
              <span className="text-fg font-mono text-[0.9375rem] sm:w-56">
                {transfer.domain}
              </span>
              <div className="flex-1">
                <TransferProgress
                  domain={transfer.domain}
                  status={transfer.status}
                  failureReason={transfer.failureReason}
                  hostedInvoiceUrl={transfer.hostedInvoiceUrl}
                  zoneId={transfer.zoneId}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {open ? (
        <TransferDomainDialog
          initialDomain={initialDomain ?? ""}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </GlassPanel>
  );
}
