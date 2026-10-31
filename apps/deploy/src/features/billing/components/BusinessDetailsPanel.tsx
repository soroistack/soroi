import type { VatIdStatus } from "~/features/billing/billing";
import type { StatusTone } from "~/ui/resource-status";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BusinessDetailsDialog } from "~/features/billing/components/BusinessDetailsDialog";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Card } from "~/ui/Card";

const VAT_ID_STATUS_TEXT: Record<
  VatIdStatus,
  { badge: string; tone: StatusTone; note: string | null }
> = {
  pending: {
    badge: "Checking",
    tone: "flare",
    note: "Checking with the EU VIES service.",
  },
  verified: { badge: "Verified", tone: "ion", note: null },
  unverified: {
    badge: "Not verified",
    tone: "danger",
    note: "Not verified by VIES. Invoices still show it; check the number.",
  },
  unavailable: {
    badge: "Not checked",
    tone: "neutral",
    note: "The EU VIES service did not answer. Invoices still show the VAT ID.",
  },
};

export function BusinessDetailsPanel() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());
  const { companyName, vatId, vatIdStatus } = data.businessDetails;
  const status = vatIdStatus ? VAT_ID_STATUS_TEXT[vatIdStatus] : null;

  return (
    <Card
      title="Business details"
      description="Add your EU VAT ID to get invoices with reverse charge (no VAT) if your business is outside Estonia."
      actions={data.canManage ? <BusinessDetailsDialog /> : null}
    >
      <dl className="grid gap-3 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-fg-muted">Company name</dt>
          <dd className="truncate">{companyName ?? "Not set"}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-fg-muted">VAT ID</dt>
          <dd className="flex items-center gap-2">
            {vatId ? (
              <span className="font-mono tabular-nums">{vatId}</span>
            ) : (
              "Not set"
            )}
            {vatId && status ? (
              <Badge tone={status.tone}>{status.badge}</Badge>
            ) : null}
          </dd>
        </div>
      </dl>
      {vatId && status?.note ? (
        <p className="text-fg-subtle text-[0.8125rem]">{status.note}</p>
      ) : null}
      {vatId && !status ? (
        <p className="text-fg-subtle text-[0.8125rem]">
          Saved. Orbit sends it to Stripe when you add a card.
        </p>
      ) : null}
      {!data.canManage ? (
        <p className="text-fg-subtle text-[0.8125rem]">
          Only owners and admins can change business details.
        </p>
      ) : null}
    </Card>
  );
}
