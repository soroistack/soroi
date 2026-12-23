import { Modal } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CopyText } from "~/features/notes/components/CopyText";
import { SwitchRow } from "~/features/notes/components/SwitchRow";
import { WATCH_PROMPT } from "~/features/notes/prompts";
import { accountUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";

// The person's own choices for every call.
export function AgentSettings({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const always = useSuspenseQuery(trpc.notes.always.queryOptions());
  const save = useMutation(
    trpc.notes.setAlways.mutationOptions({
      onSuccess: () => always.refetch(),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Modal title="Transcript and your AI" onClose={onClose}>
      <SwitchRow
        label="Always turn the transcript on"
        hint="In every call you join. Everyone sees it and chooses if their own words are written."
        on={always.data}
        onToggle={() => save.mutate({ on: !always.data })}
      />
      <div className="flex flex-col gap-3">
        <p className="text-fg-muted text-caption">
          Leave this running in Claude Code and it follows your calls and sums
          them up. The agent must be{" "}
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
