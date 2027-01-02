import { getRouteApi, useRouteContext } from "@tanstack/react-router";
import { CardRow } from "~/features/billing/components/CardRow";
import { CompanyRow } from "~/features/billing/components/CompanyRow";
import { CostRows } from "~/features/billing/components/CostRows";
import { InvoiceRow } from "~/features/billing/components/InvoiceRow";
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

  const { deployState, costs, invoices } = billing;
  return (
    <Page>
      <PageHeader
        title="Billing"
        description={`What ${name} pays for all Soroi apps together. Prices are without VAT.`}
      />
      <Section title="This month">
        {deployState === "unavailable" ? <UnavailableRow /> : null}
        {costs.length > 0 ? (
          <CostRows costs={costs} complete={deployState !== "unavailable"} />
        ) : null}
        {costs.length === 0 && deployState === "off" ? (
          <SettingRow
            label="Nothing to pay"
            value="This workspace uses no app that costs money."
          />
        ) : null}
      </Section>
      <Section title="Card and company">
        <CardRow
          card={billing.card}
          pastDueSince={billing.pastDueSince}
          takesCards={billing.takesCards}
        />
        <CompanyRow company={billing.company} />
      </Section>
      <Section title="Invoices">
        {invoices.length > 0 ? (
          <ul className="divide-line flex flex-col divide-y">
            {invoices.map((invoice) => (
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
    </Page>
  );
}
