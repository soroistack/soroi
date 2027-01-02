import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeft, Printer } from "lucide-react";
import { InvoicePaper } from "~/features/billing/components/InvoicePaper";
import { UnavailableRow } from "~/features/billing/components/UnavailableRow";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { Page } from "~/ui/Page";

const route = getRouteApi("/_app/billing/$invoiceId");

export function InvoicePage() {
  const loaded = route.useLoaderData();
  return (
    <Page>
      <div className="flex flex-col gap-4">
        {loaded.state === "ready" ? (
          <InvoicePaper invoice={loaded.invoice} />
        ) : (
          <UnavailableRow />
        )}
        <div className="flex flex-wrap justify-between gap-2 print:hidden">
          <Link to="/billing" className={buttonVariants({ variant: "ghost" })}>
            <ArrowLeft />
            All invoices
          </Link>
          {loaded.state === "ready" ? (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => window.print()}>
                <Printer />
                Print or save as PDF
              </Button>
              {loaded.invoice.payUrl ? (
                <a
                  href={loaded.invoice.payUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({ variant: "primary" })}
                >
                  Pay now
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </Page>
  );
}
