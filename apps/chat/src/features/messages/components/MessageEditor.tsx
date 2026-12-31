import type { MessageView } from "~/features/messages/server/service";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMembers } from "~/features/members/components/use-members";
import { MessageField } from "~/features/messages/components/MessageField";
import { decodeMentions, mentionLabel } from "~/features/messages/mentions";
import { useSpaceApi } from "~/features/personal/components/use-space-api";

export function MessageEditor({
  message,
  onDone,
}: {
  message: MessageView;
  onDone: () => void;
}) {
  const trpc = useSpaceApi();
  const queryClient = useQueryClient();
  const { memberOf } = useMembers();
  // A mention of someone who left the workspace stays a token, so saving keeps it.
  const [body, setBody] = useState(() =>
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
  const save = (text: string) => edit.mutate({ id: message.id, body: text });
  return (
    <div className="flex flex-col gap-2 py-1">
      <MessageField
        autoFocus
        label="Edit message"
        initialBody={body}
        onChange={setBody}
        onSubmit={save}
        onEscape={onDone}
        className="rounded-control bg-raised"
      />
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() => save(body)}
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
