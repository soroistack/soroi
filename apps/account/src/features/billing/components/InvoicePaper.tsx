import type { BillingInvoiceDocument } from "@soroi/suite/billing";
import { soroiLogo } from "@soroi/suite";
import { InvoiceParty } from "~/features/billing/components/InvoiceParty";
import { monthName } from "~/features/billing/month-name";
import { Badge } from "~/ui/Badge";
import { formatDate } from "~/ui/format-date";
import { formatCents } from "~/ui/format-money";

const STATUS = {
  open: { tone: "danger", text: "Not paid yet" },
  paid: { tone: "add", text: "Paid" },
  refunded: { tone: "neutral", text: "Refunded" },
  void: { tone: "neutral", text: "Canceled" },
} as const;

export function InvoicePaper({ invoice }: { invoice: BillingInvoiceDocument }) {
  const status = STATUS[invoice.status];
  const facts = [
    { label: "Issued", value: formatDate(invoice.issuedAt) },
    ...(invoice.month
      ? [{ label: "For", value: monthName(invoice.month) }]
      : []),
    ...(invoice.paidAt
      ? [{ label: "Paid", value: formatDate(invoice.paidAt) }]
      : []),
  ];
  return (
    <article className="paper rounded-panel bg-surface text-fg flex flex-col gap-10 p-6 sm:p-12 print:p-0">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <h1 className="font-display text-title font-medium tracking-tight break-words">
            Invoice {invoice.number}
          </h1>
          <Badge tone={status.tone}>{status.text}</Badge>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <img src={soroiLogo} alt="" className="size-10" />
          <span className="font-display text-xl font-medium tracking-tight max-sm:sr-only print:not-sr-only">
            Soroi
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
        <InvoiceParty
          role="From"
          name={invoice.seller.name}
          address={[]}
          vatId={invoice.seller.vatId}
        />
        <InvoiceParty
          role="To"
          name={invoice.buyer.name}
          address={invoice.buyer.address}
          vatId={invoice.buyer.vatId}
        />
        <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 text-sm max-sm:col-span-2">
          {facts.map(({ label, value }) => (
            <div key={label} className="contents">
              <dt className="text-fg-muted">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-col gap-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-raised text-fg-muted">
              <th className="rounded-l-control px-4 py-2 text-left font-medium">
                Soroi Deploy
              </th>
              <th className="rounded-r-control px-4 py-2 text-right font-medium whitespace-nowrap">
                Without VAT
              </th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line, index) => (
              <tr key={index} className="break-inside-avoid align-top">
                <td className="px-4 pt-3 break-words">{line.description}</td>
                <td className="px-4 pt-3 text-right tabular-nums">
                  {formatCents(line.netCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="flex w-full break-inside-avoid flex-col gap-2 self-end text-sm sm:max-w-xs">
          <div className="flex justify-between gap-4 px-4 pt-4">
            <dt className="text-fg-muted">Without VAT</dt>
            <dd className="tabular-nums">{formatCents(invoice.netCents)}</dd>
          </div>
          {invoice.taxes.map((tax, index) => (
            <div key={index} className="flex justify-between gap-4 px-4">
              <dt className="text-fg-muted">VAT {tax.percent}%</dt>
              <dd className="tabular-nums">{formatCents(tax.cents)}</dd>
            </div>
          ))}
          {invoice.reverseCharge ? (
            <div className="flex justify-between gap-4 px-4">
              <dt className="text-fg-muted">VAT, reverse charge</dt>
              <dd className="tabular-nums">{formatCents(0)}</dd>
            </div>
          ) : null}
          <div className="rounded-control bg-accent text-accent-ink mt-2 flex items-baseline justify-between gap-4 px-4 py-3 font-medium">
            <dt>Total</dt>
            <dd className="font-display text-lg tabular-nums">
              {formatCents(invoice.totalCents)}
            </dd>
          </div>
        </dl>
      </div>

      {invoice.reverseCharge ? (
        <p className="text-fg-muted text-sm">
          Reverse charge: the buyer accounts for the VAT.
        </p>
      ) : null}
    </article>
  );
}
