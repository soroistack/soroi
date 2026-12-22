import type { ConversationView } from "~/features/conversations/server/service";
import { cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMembers } from "~/features/members/components/use-members";
import { useTRPC } from "~/platform/trpc-client";

export function AssigneeSelect({
  conversation,
}: {
  conversation: ConversationView;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { members } = useMembers();
  const update = useMutation(
    trpc.conversations.update.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.conversations.pathFilter()),
    }),
  );
  return (
    <select
      aria-label="Assignee"
      value={conversation.assigneeId ?? ""}
      disabled={update.isPending}
      onChange={(event) =>
        update.mutate({
          number: conversation.number,
          assigneeId: event.target.value || null,
        })
      }
      className={cn(inputClasses, "h-8 w-auto max-w-48 pr-8")}
    >
      <option value="">Unassigned</option>
      {members.map((member) => (
        <option key={member.userId} value={member.userId}>
          {member.name.trim() || member.email}
        </option>
      ))}
    </select>
  );
}
