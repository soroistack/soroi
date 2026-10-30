import type { InvoiceRow } from "~/features/billing/billing-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const dayName = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// Monthly invoices show their month. One-off invoices (domains) show their line and date.
function invoiceLabel(row: InvoiceRow) {
  if (row.month) return monthName.format(new Date(`${row.month}-01T00:00:00Z`));
  return `${row.description ?? "One-off"}, ${dayName.format(row.date)}`;
}

const STATUS_BADGES = {
  pending: { label: "Preparing", tone: "neutral" },
  empty: { label: "Nothing to pay", tone: "neutral" },
  open: { label: "Charging", tone: "flare" },
  paid: { label: "Paid", tone: "ion" },
  failed: { label: "Payment failed", tone: "danger" },
  refunded: { label: "Refunded", tone: "neutral" },
  void: { label: "Void", tone: "neutral" },
} as const;

const column = createDataTableColumns<InvoiceRow>();

const columns = column.columns([
  column.accessor((row) => invoiceLabel(row), {
    id: "invoice",
    header: "Invoice",
  }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => {
      const badge = STATUS_BADGES[info.getValue()];
      return <Badge tone={badge.tone}>{badge.label}</Badge>;
    },
  }),
  column.accessor("totalCents", {
    header: "Total excl. VAT",
    meta: { align: "end", mono: true },
    cell: (info) => formatCents(info.getValue()),
  }),
  column.accessor("hostedInvoiceUrl", {
    header: "Document",
    enableSorting: false,
    meta: { align: "end" },
    cell: (info) => {
      const url = info.getValue();
      return url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="rounded-chip text-fg-muted hover:text-ion inline-flex items-center gap-1.5 transition-colors"
        >
          View
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ) : (
        <span className="text-fg-subtle">Not ready</span>
      );
    },
  }),
]);

export function InvoiceTable() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-fg text-base font-semibold">Invoices</h2>
      <DataTable
        caption="Invoices"
        columns={columns}
        data={data.invoices}
        getRowId={(row) => row.id}
        empty="No invoices yet. Orbit sends one at the start of each month for the month before, and one for each domain payment."
      />
    </section>
  );
}
