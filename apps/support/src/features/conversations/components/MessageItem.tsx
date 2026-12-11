import type {
  ConversationView,
  MessageView,
} from "~/features/conversations/server/service";
import { Avatar, cn } from "@soroi/ui";
import { Mail } from "lucide-react";
import { shortStamp } from "~/features/clock/format";
import { useMembers } from "~/features/members/components/use-members";
import { useSession } from "~/features/session/components/use-session";

export function MessageItem({
  item,
  conversation,
}: {
  item: MessageView;
  conversation: ConversationView;
}) {
  const session = useSession();
  const { memberOf, nameOf } = useMembers();
  const team = item.author === "team";
  const member = team && item.authorId ? memberOf(item.authorId) : null;
  const name = team
    ? nameOf(item.authorId)
    : conversation.customerName || conversation.customerEmail || "Visitor";
  return (
    <li className={cn("flex gap-3", team && "flex-row-reverse")}>
      <Avatar
        name={team ? (member?.name ?? null) : conversation.customerName}
        email={team ? (member?.email ?? null) : conversation.customerEmail}
        color={member?.color}
        className="mt-5"
      />
      <div
        className={cn(
          "flex max-w-4/5 min-w-0 flex-col gap-1",
          team && "items-end",
        )}
      >
        <div className="text-fg-subtle flex items-center gap-1.5 text-xs">
          <span className="text-fg-muted font-medium">{name}</span>
          {item.via ? <span>via {item.via}</span> : null}
          <span className="font-mono">
            {shortStamp(item.createdAt, session.timeZone)}
          </span>
          {item.source === "email" || item.emailedAt ? (
            <span
              className="inline-flex items-center gap-1"
              title={team ? "Sent by e-mail too" : "Came by e-mail"}
            >
              <Mail className="size-3" />
              {team ? "e-mailed" : "e-mail"}
            </span>
          ) : null}
        </div>
        <div
          className={cn(
            "rounded-panel px-4 py-2.5 text-sm leading-6 break-words whitespace-pre-wrap",
            team ? "bg-accent/12 text-fg" : "bg-raised text-fg",
          )}
        >
          {item.body}
        </div>
      </div>
    </li>
  );
}
