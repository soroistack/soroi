import type { BillingInvoice } from "@soroi/suite/billing";
import { Badge } from "~/ui/Badge";
import { formatDate } from "~/ui/format-date";
import { formatCents } from "~/ui/format-money";

const STATUS = {
  pending: { tone: "neutral", text: "Being prepared" },
  open: { tone: "neutral", text: "Not paid yet" },
  paid: { tone: "add", text: "Paid" },
  failed: { tone: "danger", text: "Payment failed" },
  refunded: { tone: "neutral", text: "Refunded" },
} as const;

const monthName = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

export function InvoiceRow({ invoice }: { invoice: BillingInvoice }) {
  const status = STATUS[invoice.status];
  const title = invoice.month
    ? `Soroi Deploy, ${monthName.format(new Date(invoice.date))}`
    : invoice.description;
  return (
    <li className="flex items-start justify-between gap-4 px-4 py-3 sm:px-5">
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-medium break-words">
          {invoice.hostedInvoiceUrl ? (
            <a
              href={invoice.hostedInvoiceUrl}
              target="_blank"
              rel="noreferrer"
              className="hover:text-fg-muted underline underline-offset-4 transition-colors"
            >
              {title}
            </a>
          ) : (
            title
          )}
        </span>
        <span className="text-fg-subtle text-caption">
          {invoice.month ? null : `${formatDate(invoice.date)}. `}
          {invoice.taxCents === null
            ? "VAT is on the invoice."
            : `${formatCents(invoice.netCents + invoice.taxCents)} with VAT.`}
        </span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-sm font-medium tabular-nums">
          {formatCents(invoice.netCents)}
        </span>
        <Badge tone={status.tone}>{status.text}</Badge>
      </div>
    </li>
  );
}
