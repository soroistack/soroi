import type { ReplyView } from "~/features/messages/server/service";
import { cn, memberTint } from "@soroi/ui";
import { useMembers } from "~/features/members/components/use-members";
import { messagePreview } from "~/features/personal/message-preview";

// The answered message, small: over the text field and in the answer's bubble.
export function ReplyQuote({
  reply,
  className,
}: {
  reply: ReplyView;
  className?: string;
}) {
  const { memberOf, nameOf } = useMembers();
  const color = memberOf(reply.authorId)?.color;
  return (
    <span
      className={cn(
        "bg-accent/10 rounded-chip flex min-w-0 flex-col px-2.5 py-1 text-left",
        className,
      )}
    >
      <span
        className="text-caption truncate font-semibold"
        style={color ? { color: memberTint(color).color } : undefined}
      >
        {nameOf(reply.authorId)}
      </span>
      <span className="text-fg-muted text-caption truncate">
        {reply.deleted ? "Deleted message" : messagePreview(reply, nameOf)}
      </span>
    </span>
  );
}
