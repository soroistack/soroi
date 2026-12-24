import { Modal } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CopyText } from "~/features/summary/components/CopyText";
import { LanguageSelect } from "~/features/summary/components/LanguageSelect";
import { SwitchRow } from "~/features/summary/components/SwitchRow";
import { WATCH_PROMPT } from "~/features/summary/prompts";
import { speechLanguageFor } from "~/features/summary/speech";
import { accountUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";

// The person's own choices for every call.
export function AgentSettings({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const { data, refetch } = useSuspenseQuery(
    trpc.summary.settings.queryOptions(),
  );
  const settings = data ?? {
    always: false,
    language: speechLanguageFor(navigator.languages),
  };
  const save = useMutation(
    trpc.summary.saveSettings.mutationOptions({
      onSuccess: () => refetch(),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Modal title="AI summary" onClose={onClose}>
      <SwitchRow
        label="Always turn the AI summary on"
        hint="In every call of your workspace that you join. Everyone in the call sees that it is on."
        on={settings.always}
        onToggle={() => save.mutate({ ...settings, always: !settings.always })}
      />
      <LanguageSelect
        value={settings.language}
        onChange={(language) => save.mutate({ ...settings, language })}
      />
      <div className="flex flex-col gap-3">
        <p className="text-fg-muted text-caption">
          Leave this running in Claude Code and it writes the summary of your
          calls. The agent must be{" "}
          <a
            href={accountUrl("/agents")}
            className="text-accent underline-offset-2 hover:underline"
          >
            connected to Soroi
          </a>
          .
        </p>
        <CopyText label="Copy prompt" text={WATCH_PROMPT} />
      </div>
    </Modal>
  );
}
