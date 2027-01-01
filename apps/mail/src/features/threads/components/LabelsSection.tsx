import { useSuspenseQuery } from "@tanstack/react-query";
import { SettingsSection } from "~/features/mailbox/components/SettingsSection";
import { useBox } from "~/features/mailbox/components/use-box";
import { LabelRow } from "~/features/threads/components/LabelRow";
import { useTRPC } from "~/platform/trpc-client";

export function LabelsSection() {
  const trpc = useTRPC();
  const box = useBox();
  const { data: labels } = useSuspenseQuery(
    trpc.threads.labels.queryOptions({ box }),
  );
  return (
    <SettingsSection
      title="Labels"
      text="Press Shift and L on a mail to label it or to make a new label. An import brings your Gmail labels."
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
