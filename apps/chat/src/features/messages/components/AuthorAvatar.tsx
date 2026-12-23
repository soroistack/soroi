import type { MessageView } from "~/features/messages/server/service";
import { Avatar } from "@soroi/ui";
import { useMembers } from "~/features/members/components/use-members";

export function AuthorAvatar({ message }: { message: MessageView }) {
  const { memberOf } = useMembers();
  if (message.botName && message.botIconUrl)
    return (
      <img
        src={message.botIconUrl}
        alt=""
        referrerPolicy="no-referrer"
        loading="lazy"
        className="bg-raised mt-0.5 size-8 shrink-0 rounded-full object-cover"
      />
    );
  if (message.botName)
    return (
      <Avatar name={message.botName} email={null} className="mt-0.5 size-8" />
    );
  const author = memberOf(message.authorId);
  return (
    <Avatar
      name={author?.name ?? null}
      email={author?.email ?? null}
      color={author?.color}
      className="mt-0.5 size-8"
    />
  );
}
