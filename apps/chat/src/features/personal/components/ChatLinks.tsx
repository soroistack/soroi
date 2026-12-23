import { Avatar, cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { NoticeCount } from "~/features/channels/components/NoticeCount";
import { useMembers } from "~/features/members/components/use-members";
import { useTRPC } from "~/platform/trpc-client";

// The person's chats and groups, newest first.
export function ChatLinks() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.personal.channels.sidebar.queryOptions(),
  );
  const { memberOf, nameOf } = useMembers();
  const params = useParams({ strict: false });
  if (!data.directs.length)
    return <p className="text-fg-subtle px-2.5 py-1 text-sm">No chats yet</p>;
  return data.directs.map((chat) => {
    const person = memberOf(chat.people[0] ?? "");
    return (
      <Link
        key={chat.id}
        to="/personal/$channelId"
        params={{ channelId: chat.id }}
        className={cn(
          "rounded-control flex h-9 items-center gap-2 px-2.5 text-sm transition-colors",
          params.channelId === chat.id
            ? "bg-raised text-fg"
            : chat.unread
              ? "text-fg hover:bg-raised/60 font-semibold"
              : "text-fg-muted hover:bg-raised/60 hover:text-fg",
        )}
      >
        {chat.kind === "group" ? (
          <span className="bg-raised text-fg-subtle grid size-5 shrink-0 place-items-center rounded-full">
            <Users className="size-3" />
          </span>
        ) : (
          <Avatar
            name={person?.name ?? null}
            email={null}
            color={person?.color}
            className="size-5"
          />
        )}
        <span className="min-w-0 flex-1 truncate">
          {chat.kind === "group" ? chat.name : nameOf(chat.people[0])}
        </span>
        <NoticeCount count={chat.notices} />
      </Link>
    );
  });
}
