import type {
  AttachmentView,
  MessageView,
  ReplyView,
} from "~/features/messages/server/service";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PENDING_SEQ } from "~/features/messages/messages-query";
import { useSpaceApi } from "~/features/personal/components/use-space-api";
import { useSession } from "~/features/session/components/use-session";

export type SendArgs = {
  body: string;
  attachments: AttachmentView[];
  replyTo?: ReplyView | null;
};

// Shows the message at once, before the server answers. The live update or the answer replaces it.
export function useSendMessage(channelId: string, parentId: string | null) {
  const trpc = useSpaceApi();
  const queryClient = useQueryClient();
  const session = useSession();
  const listKey = trpc.messages.list.infiniteQueryKey({ channelId });
  const threadKey = parentId
    ? trpc.messages.thread.queryKey({ rootId: parentId })
    : null;

  const mutation = useMutation(
    trpc.messages.send.mutationOptions({
      onSettled: async () => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: listKey }),
          threadKey
            ? queryClient.invalidateQueries({ queryKey: threadKey })
            : null,
        ]);
      },
    }),
  );

  function send(
    args: SendArgs,
    options: { onError: (message: string) => void },
  ) {
    const id = crypto.randomUUID();
    const optimistic: MessageView = {
      id,
      seq: PENDING_SEQ,
      channelId,
      parentId,
      authorId: session.user.id,
      body: args.body,
      createdAt: new Date(),
      editedAt: null,
      deleted: false,
      replyCount: 0,
      lastReplySeq: null,
      lastReplyAt: null,
      via: null,
      botName: null,
      botIconUrl: null,
      reactions: [],
      attachments: args.attachments,
      call: null,
      replyTo: args.replyTo ?? null,
    };
    if (threadKey) {
      queryClient.setQueryData(threadKey, (old) =>
        old ? { ...old, replies: [...old.replies, optimistic] } : old,
      );
    } else {
      queryClient.setQueryData(listKey, (old) => {
        const [first, ...rest] = old?.pages ?? [];
        if (!old || !first) return old;
        return {
          ...old,
          pages: [
            { ...first, messages: [...first.messages, optimistic] },
            ...rest,
          ],
        };
      });
    }
    mutation.mutate(
      {
        id,
        channelId,
        parentId,
        replyToId: args.replyTo?.id,
        body: args.body,
        attachmentIds: args.attachments.map((file) => file.id),
      },
      { onError: (error) => options.onError(error.message) },
    );
  }

  return send;
}
