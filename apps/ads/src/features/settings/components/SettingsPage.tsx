import { PageHeader } from "@soroi/ui";
import { BudgetForm } from "~/features/budget/components/BudgetForm";
import { AgentSection } from "~/features/settings/components/AgentSection";
import { ResultNameForm } from "~/features/settings/components/ResultNameForm";
import { BriefForm } from "~/features/social/components/BriefForm";

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <BudgetForm />
      <ResultNameForm />
      <BriefForm />
      <AgentSection />
    </>
  );
}
