import type { ConversationView } from "~/features/conversations/server/service";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ReplyForm } from "~/features/conversations/components/ReplyForm";
import { useTRPC } from "~/platform/trpc-client";

export function ReplyBox({ conversation }: { conversation: ConversationView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const reply = useMutation(
    trpc.conversations.reply.mutationOptions({
      onSuccess: (result) => {
        setBody("");
        if (result.emailed)
          toast.success(
            `Sent by e-mail to ${result.conversation.customerEmail}.`,
          );
        return queryClient.invalidateQueries(trpc.conversations.pathFilter());
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <ReplyForm
      conversation={conversation}
      body={body}
      pending={reply.isPending}
      onBody={setBody}
      onSend={(close) => {
        if (!body.trim() || reply.isPending) return;
        reply.mutate({ number: conversation.number, body, close });
      }}
    />
  );
}
