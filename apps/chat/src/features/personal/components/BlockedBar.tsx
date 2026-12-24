import type { ChannelData } from "~/features/channels/components/use-channel";
import { Button } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { useMembers } from "~/features/members/components/use-members";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useTRPC } from "~/platform/trpc-client";

// In place of the text field when one of the two blocked the other.
export function BlockedBar({ channel }: { channel: ChannelData }) {
  const trpc = useTRPC();
  const { nameOf } = useMembers();
  const { refresh, onError } = usePersonalChange();
  const unblock = useMutation(
    trpc.personal.blocks.remove.mutationOptions({
      onSuccess: refresh,
      onError,
    }),
  );
  const userId = channel.people[0]!;
  return (
    <div className="bg-surface/70 rounded-panel mx-4 mb-4 flex min-h-14 items-center justify-between gap-4 px-4 py-3">
      <p className="text-fg-muted text-sm">
        {channel.blocked === "mine"
          ? `You blocked ${nameOf(userId)}.`
          : "You cannot write in this chat now."}
      </p>
      {channel.blocked === "mine" ? (
        <Button
          size="sm"
          loading={unblock.isPending}
          onClick={() => unblock.mutate({ userId })}
        >
          Unblock
        </Button>
      ) : null}
    </div>
  );
}
