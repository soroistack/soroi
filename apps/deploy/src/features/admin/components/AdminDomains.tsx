import { DomainOperatorPanel } from "~/features/domains/components/DomainOperatorPanel";
import { PageHeader } from "~/ui/PageHeader";

export function AdminDomains() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Domains"
        description="Registrar balances, the exchange rate and every registration."
      />
      <DomainOperatorPanel />
    </div>
  );
}
