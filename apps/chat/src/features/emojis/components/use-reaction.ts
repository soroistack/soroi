import type { Reaction } from "~/features/messages/server/schema";
import type { MessageView } from "~/features/messages/server/service";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { applyReaction } from "~/features/emojis/reaction-list";
import { useSpaceApi } from "~/features/personal/components/use-space-api";
import { useSession } from "~/features/session/components/use-session";

// Shows the reaction at once in the channel and the thread. The answer or the live update corrects it.
export function useReaction(message: MessageView) {
  const trpc = useSpaceApi();
  const queryClient = useQueryClient();
  const session = useSession();
  const listKey = trpc.messages.list.infiniteQueryKey({
    channelId: message.channelId,
  });
  const threadKey = trpc.messages.thread.queryKey({
    rootId: message.parentId ?? message.id,
  });

  function patch(change: (list: Reaction[]) => Reaction[]) {
    const update = (item: MessageView) =>
      item.id === message.id
        ? { ...item, reactions: change(item.reactions) }
        : item;
    queryClient.setQueryData(listKey, (old) =>
      old
        ? {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              messages: page.messages.map(update),
            })),
          }
        : old,
    );
    queryClient.setQueryData(threadKey, (old) =>
      old ? { root: update(old.root), replies: old.replies.map(update) } : old,
    );
  }

  const mutation = useMutation(
    trpc.emojis.react.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSettled: () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: listKey }),
          queryClient.invalidateQueries({ queryKey: threadKey }),
        ]),
    }),
  );

  return (emoji: string, on: boolean) => {
    patch((list) => applyReaction(list, session.user.id, emoji, on));
    mutation.mutate({ messageId: message.id, emoji, on });
  };
}
