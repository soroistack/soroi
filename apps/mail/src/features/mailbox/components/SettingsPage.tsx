import { PageHeader } from "@soroi/ui";
import { ImportSection } from "~/features/imports/components/ImportSection";
import { AgentSection } from "~/features/mailbox/components/AgentSection";
import { ForwardingSection } from "~/features/mailbox/components/ForwardingSection";
import { SendingSection } from "~/features/mailbox/components/SendingSection";
import { LabelsSection } from "~/features/threads/components/LabelsSection";

export function SettingsPage() {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-12 px-4 py-8 pb-20 sm:px-6">
        <PageHeader
          title="Settings"
          description="This mailbox is only yours. Nobody else in the workspace can open it."
        />
        <ForwardingSection />
        <SendingSection />
        <ImportSection />
        <LabelsSection />
        <AgentSection />
      </div>
    </div>
  );
}
