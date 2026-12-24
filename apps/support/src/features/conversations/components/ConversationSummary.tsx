import type { ConversationView } from "~/features/conversations/server/service";
import { Avatar, cn } from "@soroi/ui";
import { Mail, MessageCircle } from "lucide-react";
import { useMembers } from "~/features/members/components/use-members";

// What a row of the inbox shows. The landing page uses it without the link.
export function ConversationSummary({
  item,
  time,
}: {
  item: ConversationView;
  time: string;
}) {
  const { memberOf } = useMembers();
  const assignee = item.assigneeId ? memberOf(item.assigneeId) : null;
  const waiting = item.waiting && item.status === "open";
  const Channel = item.channel === "email" ? Mail : MessageCircle;
  return (
    <>
      <div className="flex items-center gap-2">
        {waiting ? (
          <span
            className="bg-plasma size-2 shrink-0 rounded-full"
            title="Waiting for an answer"
          />
        ) : null}
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-sm",
            waiting ? "text-fg font-semibold" : "text-fg",
          )}
        >
          {item.customerName || item.customerEmail || "Visitor"}
        </span>
        <span className="text-fg-subtle text-2xs shrink-0 font-mono">
          {time}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Channel className="text-fg-subtle size-3.5 shrink-0" />
        <span className="text-fg-muted min-w-0 flex-1 truncate text-sm">
          <span className="text-fg-subtle font-mono">#{item.number}</span>{" "}
          {item.subject}
        </span>
        {assignee ? (
          <Avatar
            name={assignee.name || null}
            email={assignee.email}
            color={assignee.color}
            className="size-5"
          />
        ) : null}
      </div>
      <p className="text-fg-subtle line-clamp-1 text-sm">{item.preview}</p>
    </>
  );
}
