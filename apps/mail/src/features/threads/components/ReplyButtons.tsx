import type { ComposeMode } from "~/features/compose/server/quote";
import type { MessageView } from "~/features/threads/server/service";
import { Button } from "@soroi/ui";
import { Forward, Reply, ReplyAll } from "lucide-react";
import { useCreateDraft } from "~/features/compose/components/use-create-draft";

export function ReplyButtons({ message }: { message: MessageView }) {
  const create = useCreateDraft();
  const start = (mode: ComposeMode) =>
    create.mutate({ mode, messageId: message.id });
  const { head } = message;
  return (
    <div className="flex flex-wrap gap-2 px-1 pt-2">
      <Button
        size="sm"
        disabled={create.isPending}
        onClick={() => start("reply")}
      >
        <Reply />
        Reply
      </Button>
      {head.to.length + head.cc.length > 1 ? (
        <Button
          size="sm"
          disabled={create.isPending}
          onClick={() => start("replyAll")}
        >
          <ReplyAll />
          Reply to all
        </Button>
      ) : null}
      <Button
        size="sm"
        disabled={create.isPending}
        onClick={() => start("forward")}
      >
        <Forward />
        Forward
      </Button>
    </div>
  );
}
