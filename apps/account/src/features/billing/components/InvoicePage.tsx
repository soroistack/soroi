import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeft, Printer } from "lucide-react";
import { InvoicePaper } from "~/features/billing/components/InvoicePaper";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { Page } from "~/ui/Page";

const route = getRouteApi("/_app/billing/$invoiceId");

export function InvoicePage() {
  const invoice = route.useLoaderData();
  return (
    <Page>
      <div className="flex flex-col gap-4">
        <InvoicePaper invoice={invoice} />
        <div className="flex flex-wrap justify-between gap-2 print:hidden">
          <Link to="/billing" className={buttonVariants({ variant: "ghost" })}>
            <ArrowLeft />
            All invoices
          </Link>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => window.print()}>
              <Printer />
              Print or save as PDF
            </Button>
            {invoice.payUrl ? (
              <a
                href={invoice.payUrl}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "primary" })}
              >
                Pay now
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </Page>
  );
}
