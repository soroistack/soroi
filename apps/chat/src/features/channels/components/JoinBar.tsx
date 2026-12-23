import type { ChannelData } from "~/features/channels/components/use-channel";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// In place of the text field in an archived channel and in one the person is not in.
export function JoinBar({ channel }: { channel: ChannelData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const channelId = channel.id;
  const join = useMutation(
    trpc.channels.join.mutationOptions({
      // Only people in the channel see its calls, so the messages load again too.
      onSuccess: () =>
        Promise.all([
          queryClient.invalidateQueries(trpc.channels.pathFilter()),
          queryClient.invalidateQueries(trpc.calls.pathFilter()),
          queryClient.invalidateQueries(
            trpc.messages.list.infiniteQueryFilter({ channelId }),
          ),
        ]),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <div className="bg-surface/70 rounded-panel mx-4 mb-4 flex min-h-14 items-center justify-between gap-4 px-4 py-3">
      {channel.archivedAt ? (
        <p className="text-fg-muted text-sm">
          This channel is archived. You can read it, but not write.
        </p>
      ) : (
        <>
          <p className="text-fg-muted text-sm">
            You are not in #{channel.name}.
          </p>
          <Button
            variant="primary"
            size="sm"
            loading={join.isPending}
            onClick={() => join.mutate({ channelId })}
          >
            Join channel
          </Button>
        </>
      )}
    </div>
  );
}
