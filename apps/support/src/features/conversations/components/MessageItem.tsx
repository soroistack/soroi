import type {
  ConversationView,
  MessageView,
} from "~/features/conversations/server/service";
import { Avatar, cn } from "@soroi/ui";
import { CircleAlert, Mail } from "lucide-react";
import { shortStamp } from "~/features/clock/format";
import { AttachmentItem } from "~/features/conversations/components/AttachmentItem";
import { customerName } from "~/features/conversations/components/customer-name";
import { CustomerAvatar } from "~/features/conversations/components/CustomerAvatar";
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
  const name = team ? nameOf(item.authorId) : customerName(conversation);
  return (
    <li className={cn("flex gap-3", team && "flex-row-reverse")}>
      {team ? (
        <Avatar
          name={member?.name ?? null}
          email={member?.email ?? null}
          color={member?.color}
          className="mt-5"
        />
      ) : (
        <CustomerAvatar conversation={conversation} className="mt-5" />
      )}
      <div
        className={cn(
          "flex max-w-4/5 min-w-0 flex-col gap-1",
          team ? "items-end" : "items-start",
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
        {item.attachments.map((attachment, index) => (
          <AttachmentItem key={index} item={attachment} />
        ))}
        {item.body || item.deletedAt ? (
          <div
            className={cn(
              "rounded-panel px-4 py-2.5 text-sm leading-6 break-words whitespace-pre-wrap",
              team ? "bg-accent/12 text-fg" : "bg-raised text-fg",
              item.deletedAt && "text-fg-subtle",
            )}
          >
            {item.deletedAt
              ? "The customer took this message back."
              : item.body}
          </div>
        ) : null}
        {item.sendError ? (
          <p className="text-danger text-caption flex items-center gap-1.5">
            <CircleAlert className="size-3.5 shrink-0" />
            Not delivered. {item.sendError}
          </p>
        ) : null}
      </div>
    </li>
  );
}
