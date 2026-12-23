import type { ConversationView } from "~/features/conversations/server/service";
import { Avatar, cn } from "@soroi/ui";

// The picture lies over the initials: when Meta's address stops working, the initials show.
export function CustomerAvatar({
  conversation,
  className,
}: {
  conversation: ConversationView;
  className?: string;
}) {
  return (
    <span className={cn("relative size-7 shrink-0", className)}>
      <Avatar
        name={conversation.customerName ?? conversation.customerHandle}
        email={conversation.customerEmail}
      />
      {conversation.customerAvatarUrl ? (
        <img
          src={conversation.customerAvatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full rounded-full object-cover"
        />
      ) : null}
    </span>
  );
}
