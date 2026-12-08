import { PageHeader } from "@soroi/ui";
import { AccountsSection } from "~/features/accounts/components/AccountsSection";
import { PagesSection } from "~/features/pages/components/PagesSection";

export function AccountsPage() {
  return (
    <>
      <PageHeader title="Accounts" />
      <AccountsSection />
      <PagesSection />
    </>
  );
}
