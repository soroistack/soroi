import { PageHeader } from "@soroi/ui";
import { BudgetForm } from "~/features/budget/components/BudgetForm";
import { AgentSection } from "~/features/settings/components/AgentSection";
import { ResultNameForm } from "~/features/settings/components/ResultNameForm";

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <BudgetForm />
      <ResultNameForm />
      <AgentSection />
    </>
  );
}
