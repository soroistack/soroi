import type { ChatSummary } from "~/features/personal/components/ChatRow";
import { cn } from "@soroi/ui";
import { NoticeCount } from "~/features/channels/components/NoticeCount";
import { listStamp } from "~/features/clock/format";
import { useMembers } from "~/features/members/components/use-members";
import { ChatAvatar } from "~/features/personal/components/ChatAvatar";
import { messagePreview } from "~/features/personal/message-preview";
import { useSession } from "~/features/session/components/use-session";

export function ChatRowBody({ chat }: { chat: ChatSummary }) {
  const session = useSession();
  const { nameOf } = useMembers();
  const { last } = chat;
  const from =
    last?.authorId === session.user.id
      ? "You: "
      : last && chat.kind === "group"
        ? `${nameOf(last.authorId).split(" ")[0]}: `
        : "";
  return (
    <>
      <ChatAvatar chat={chat} className="size-12 text-base" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate font-semibold">
            {chat.kind === "group" ? chat.name : nameOf(chat.people[0])}
          </span>
          <time className="text-fg-subtle text-2xs shrink-0 tabular-nums">
            {listStamp(last?.createdAt ?? chat.createdAt, session.timeZone)}
          </time>
        </span>
        <span className="flex h-5 items-center gap-2 text-sm">
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              chat.notices ? "text-fg" : "text-fg-muted",
            )}
          >
            {last ? from + messagePreview(last, nameOf) : "No messages yet"}
          </span>
          <NoticeCount count={chat.notices} />
        </span>
      </span>
    </>
  );
}
