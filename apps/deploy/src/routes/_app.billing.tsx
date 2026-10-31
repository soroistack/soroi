import { createFileRoute } from "@tanstack/react-router";
import { BusinessDetailsPanel } from "~/features/billing/components/BusinessDetailsPanel";
import { CardPanel } from "~/features/billing/components/CardPanel";
import { InvoiceTable } from "~/features/billing/components/InvoiceTable";
import { PaymentProblemBanner } from "~/features/billing/components/PaymentProblemBanner";
import { QuotaPanel } from "~/features/billing/components/QuotaPanel";
import { SpendPanel } from "~/features/billing/components/SpendPanel";
import { UsageTable } from "~/features/billing/components/UsageTable";
import { PageHeader } from "~/ui/PageHeader";

export const Route = createFileRoute("/_app/billing")({
  head: () => ({ meta: [{ title: "Billing · Orbit" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.billing.overview.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10 sm:px-8">
      <PageHeader
        title="Billing"
        description="What your workspace costs, the card Orbit charges and the limits that keep spend in check."
      />
      <PaymentProblemBanner />
      <SpendPanel />
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-8">
          <CardPanel />
          <BusinessDetailsPanel />
        </div>
        <QuotaPanel />
      </div>
      <UsageTable />
      <InvoiceTable />
    </main>
  );
}
