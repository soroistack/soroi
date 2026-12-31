import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ImportSection } from "~/features/imports/components/ImportSection";
import { AddressesSection } from "~/features/mailbox/components/AddressesSection";
import { AgentSection } from "~/features/mailbox/components/AgentSection";
import { ForwardingSection } from "~/features/mailbox/components/ForwardingSection";
import { SendingSection } from "~/features/mailbox/components/SendingSection";
import { useBox } from "~/features/mailbox/components/use-box";
import { useGoBack } from "~/features/shell/components/use-go-back";
import { focusOnOpen } from "~/features/shell/look";
import { HintBar } from "~/features/shortcuts/components/HintBar";
import { useKeys } from "~/features/shortcuts/use-keys";
import { LabelsSection } from "~/features/threads/components/LabelsSection";
import { useTRPC } from "~/platform/trpc-client";

export function SettingsPage() {
  const trpc = useTRPC();
  const box = useBox();
  const { data: setup } = useSuspenseQuery(
    trpc.mailbox.setup.queryOptions({ box }),
  );
  useKeys({ back: useGoBack() });
  return (
    <>
      <div
        key={box}
        data-page
        ref={focusOnOpen}
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-y-auto outline-none"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-12 px-4 py-8 pb-20 sm:px-6">
          <PageHeader
            title="Settings"
            description={`For ${setup.address}. Only you can open this mailbox.`}
          />
          <ForwardingSection />
          <SendingSection />
          <ImportSection />
          <LabelsSection />
          <AddressesSection />
          <AgentSection />
        </div>
      </div>
      <HintBar
        ids={[
          "copyForwarding",
          "importFile",
          "addAddress",
          "copyPrompt",
          "back",
        ]}
      />
    </>
  );
}
