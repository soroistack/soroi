import type { MessageView } from "~/features/messages/server/service";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMembers } from "~/features/members/components/use-members";
import { decodeMentions, mentionLabel } from "~/features/messages/mentions";
import { useTRPC } from "~/platform/trpc-client";

export function MessageEditor({
  message,
  onDone,
}: {
  message: MessageView;
  onDone: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { memberOf } = useMembers();
  // A mention of someone who left the workspace stays a token, so saving keeps it.
  const [text, setText] = useState(() =>
    decodeMentions(message.body, (userId) => {
      const member = memberOf(userId);
      return member ? mentionLabel(member) : null;
    }),
  );
  const edit = useMutation(
    trpc.messages.edit.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries(
            trpc.messages.list.infiniteQueryFilter({
              channelId: message.channelId,
            }),
          ),
          queryClient.invalidateQueries(trpc.messages.thread.pathFilter()),
        ]);
        onDone();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const save = () => edit.mutate({ id: message.id, body: text });
  return (
    <div className="flex flex-col gap-2 py-1">
      <textarea
        autoFocus
        value={text}
        aria-label="Edit message"
        onChange={(event) => setText(event.target.value)}
        onFocus={(event) =>
          event.currentTarget.setSelectionRange(text.length, text.length)
        }
        onKeyDown={(event) => {
          if (event.key === "Escape") onDone();
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            save();
          }
        }}
        className="rounded-control bg-raised field-sizing-content max-h-60 min-h-10 resize-none px-3 py-2 text-sm leading-6 outline-none"
      />
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={save}
          loading={edit.isPending}
        >
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <span className="text-fg-subtle text-2xs">
          Enter saves, Escape cancels.
        </span>
      </div>
    </div>
  );
}
