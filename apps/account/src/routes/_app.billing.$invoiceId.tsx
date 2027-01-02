import { createFileRoute } from "@tanstack/react-router";
import { InvoicePage } from "~/features/billing/components/InvoicePage";
import { getInvoice } from "~/features/billing/functions";

export const Route = createFileRoute("/_app/billing/$invoiceId")({
  loader: ({ params }) => getInvoice({ data: params }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData?.state === "ready"
            ? `Soroi invoice ${loaderData.invoice.number}`
            : "Invoice · Soroi Account",
      },
    ],
  }),
  component: InvoicePage,
});
