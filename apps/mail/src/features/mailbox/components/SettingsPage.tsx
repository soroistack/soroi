import { AddressesSection } from "~/features/mailbox/components/AddressesSection";
import { AgentSection } from "~/features/mailbox/components/AgentSection";
import { SettingsFrame } from "~/features/mailbox/components/SettingsFrame";
import { LabelsSection } from "~/features/threads/components/LabelsSection";

export function SettingsPage() {
  return (
    <SettingsFrame page="General" keys={["addAddress", "copyPrompt"]}>
      <AddressesSection />
      <LabelsSection />
      <AgentSection />
    </SettingsFrame>
  );
}
