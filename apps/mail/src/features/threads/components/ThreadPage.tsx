import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useBox } from "~/features/mailbox/components/use-box";
import { Conversation } from "~/features/threads/components/Conversation";
import { useTRPC } from "~/platform/trpc-client";

export function ThreadPage() {
  const { threadId } = useParams({ from: "/_app/mail/$box/$threadId" });
  const box = useBox();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.threads.get.queryOptions({ box, id: threadId }),
  );
  return (
    <Conversation
      key={threadId}
      thread={data.thread}
      messages={data.messages}
    />
  );
}
