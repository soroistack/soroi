import { useSuspenseQuery } from "@tanstack/react-query";
import { SettingsSection } from "~/features/mailbox/components/SettingsSection";
import { LabelRow } from "~/features/threads/components/LabelRow";
import { useTRPC } from "~/platform/trpc-client";

export function LabelsSection() {
  const trpc = useTRPC();
  const { data: labels } = useSuspenseQuery(trpc.threads.labels.queryOptions());
  return (
    <SettingsSection
      title="Labels"
      text="Make a label from the Label button of an open mail. An import brings your Gmail labels."
    >
      {labels.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {labels.map((label) => (
            <LabelRow key={label.id} label={label} />
          ))}
        </ul>
      ) : (
        <p className="text-fg-subtle text-sm">No labels yet.</p>
      )}
    </SettingsSection>
  );
}
