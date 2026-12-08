import { PageHeader } from "@soroi/ui";
import { AccountsSection } from "~/features/accounts/components/AccountsSection";
import { BudgetForm } from "~/features/budget/components/BudgetForm";
import { AgentSection } from "~/features/settings/components/AgentSection";

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <AccountsSection />
      <BudgetForm />
      <AgentSection />
    </>
  );
}
