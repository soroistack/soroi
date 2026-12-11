import type { ConversationView } from "~/features/conversations/server/service";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
  const send = (close: boolean) => {
    if (!body.trim() || reply.isPending) return;
    reply.mutate({ number: conversation.number, body, close });
  };
  const hint =
    conversation.channel === "email"
      ? `Goes by e-mail to ${conversation.customerEmail}.`
      : conversation.customerEmail
        ? `Shows in the chat. Goes by e-mail to ${conversation.customerEmail} if the chat is closed.`
        : "Shows in the chat. The visitor left no e-mail.";
  return (
    <form
      className="bg-surface/40 px-4 py-3 sm:px-6"
      onSubmit={(event) => {
        event.preventDefault();
        send(false);
      }}
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-2">
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              send(false);
            }
          }}
          rows={3}
          placeholder="Write an answer"
          aria-label="Answer"
          className={cn(inputClasses, "resize-y py-2 leading-6")}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-fg-subtle text-caption">{hint}</p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!body.trim() || reply.isPending}
              onClick={() => send(true)}
            >
              Send and close
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="primary"
              loading={reply.isPending}
              disabled={!body.trim()}
              title="Ctrl Enter"
            >
              Send
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
