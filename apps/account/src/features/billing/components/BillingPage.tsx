import { getRouteApi, useRouteContext } from "@tanstack/react-router";
import { CompanyRows } from "~/features/billing/components/CompanyRows";
import { CostRows } from "~/features/billing/components/CostRows";
import { InvoiceRow } from "~/features/billing/components/InvoiceRow";
import { PaymentRow } from "~/features/billing/components/PaymentRow";
import { UnavailableRow } from "~/features/billing/components/UnavailableRow";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

const route = getRouteApi("/_app/billing/");

export function BillingPage() {
  const billing = route.useLoaderData();
  const { session } = useRouteContext({ from: "/_app" });
  const name = session.workspace?.name ?? "this workspace";

  if (!billing.allowed) {
    return (
      <Page>
        <PageHeader
          title="Billing"
          description={`Only owners and admins of ${name} can see its costs, card and invoices.`}
        />
      </Page>
    );
  }

  const { deploy, costs } = billing;
  return (
    <Page>
      <PageHeader
        title="Billing"
        description={`What ${name} pays for Soroi. Prices are without VAT.`}
      />
      <Section title="This month">
        {deploy.state === "unavailable" ? <UnavailableRow /> : null}
        {costs.length > 0 ? (
          <CostRows costs={costs} complete={deploy.state !== "unavailable"} />
        ) : null}
        {costs.length === 0 && deploy.state === "off" ? (
          <SettingRow
            label="Nothing to pay"
            value="This workspace uses no app that costs money."
          />
        ) : null}
      </Section>
      {deploy.state === "ready" ? (
        <>
          <Section title="Card and company">
            <PaymentRow
              card={deploy.summary.card}
              pastDueSince={deploy.summary.pastDueSince}
            />
            <CompanyRows company={deploy.summary.company} />
          </Section>
          <Section title="Invoices">
            {deploy.summary.invoices.length > 0 ? (
              <ul className="divide-line flex flex-col divide-y">
                {deploy.summary.invoices.map((invoice) => (
                  <InvoiceRow key={invoice.id} invoice={invoice} />
                ))}
              </ul>
            ) : (
              <SettingRow
                label="No invoices yet"
                value="The first one comes after the first month with costs."
              />
            )}
          </Section>
        </>
      ) : null}
    </Page>
  );
}
