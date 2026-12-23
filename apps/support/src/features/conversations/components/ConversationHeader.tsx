import type { ConversationView } from "~/features/conversations/server/service";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, RotateCcw } from "lucide-react";
import { AgentPromptButton } from "~/features/conversations/components/AgentPromptButton";
import { AssigneeSelect } from "~/features/conversations/components/AssigneeSelect";
import { CustomerLine } from "~/features/conversations/components/CustomerLine";
import { useTRPC } from "~/platform/trpc-client";

export function ConversationHeader({
  conversation,
}: {
  conversation: ConversationView;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const update = useMutation(
    trpc.conversations.update.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.conversations.pathFilter()),
    }),
  );
  const closed = conversation.status === "closed";
  return (
    <header className="bg-surface/40 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
      <Link
        to="/inbox"
        search={(prev) => prev}
        aria-label="Back to the inbox"
        className="rounded-chip text-fg-muted hover:bg-raised grid size-8 place-items-center md:hidden"
      >
        <ArrowLeft className="size-4" />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-semibold">
          <span className="text-fg-subtle font-mono font-normal">
            #{conversation.number}
          </span>{" "}
          {conversation.subject}
        </h1>
        <CustomerLine conversation={conversation} />
      </div>
      <div className="flex items-center gap-2">
        <AgentPromptButton number={conversation.number} />
        <AssigneeSelect conversation={conversation} />
        <Button
          size="sm"
          variant={closed ? "secondary" : "primary"}
          loading={update.isPending}
          onClick={() =>
            update.mutate({
              number: conversation.number,
              status: closed ? "open" : "closed",
            })
          }
        >
          {closed ? <RotateCcw /> : <Check />}
          {closed ? "Reopen" : "Close"}
        </Button>
      </div>
    </header>
  );
}
