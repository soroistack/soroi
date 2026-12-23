import { useEffect } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { ComposeForm } from "~/features/compose/components/ComposeForm";
import { MessageItem } from "~/features/threads/components/MessageItem";
import { ReplyButtons } from "~/features/threads/components/ReplyButtons";
import { ThreadHeader } from "~/features/threads/components/ThreadHeader";
import { useUpdateThreads } from "~/features/threads/components/use-update-threads";
import { useTRPC } from "~/platform/trpc-client";

export function ThreadPage() {
  const { threadId } = useParams({ from: "/_app/mail/_list/$threadId" });
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.threads.get.queryOptions({ id: threadId }),
  );
  const { data: drafts } = useSuspenseQuery(trpc.drafts.list.queryOptions());
  const { thread, messages } = data;
  const { mutate } = useUpdateThreads().update;
  // An open thread is read, also when an answer comes in while it is open.
  useEffect(() => {
    if (thread.unread > 0) mutate({ ids: [thread.id], unread: false });
  }, [thread.id, thread.unread, mutate]);
  const ids = new Set(messages.map((item) => item.id));
  const answers = drafts.filter(
    (item) => item.replyToId && ids.has(item.replyToId),
  );
  const last = messages.at(-1);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" key={thread.id}>
      <ThreadHeader thread={thread} />
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-2 px-3 pb-10 sm:px-6">
        {messages.map((item) => (
          <MessageItem
            key={item.id}
            item={item}
            startsOpen={item === last || item.unread}
          />
        ))}
        {answers.map((draft) => (
          <ComposeForm key={draft.id} draft={draft} inThread />
        ))}
        {answers.length === 0 && last ? <ReplyButtons message={last} /> : null}
      </div>
    </div>
  );
}
