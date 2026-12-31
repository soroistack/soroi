import type { DemoWorkspace } from "~/features/landing/demo-messages";
import { useState } from "react";
import { Avatar } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Hash } from "lucide-react";
import { rowState } from "~/features/channels/components/channel-row";
import { NoticeCount } from "~/features/channels/components/NoticeCount";
import { DemoChannel } from "~/features/landing/components/DemoChannel";
import { useMembers } from "~/features/members/components/use-members";
import { useTRPC } from "~/platform/trpc-client";

// The list of chats and the open one.
export function ChatPane({
  workspace,
  directOnly = false,
}: {
  workspace: DemoWorkspace;
  directOnly?: boolean;
}) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.channels.sidebar.queryOptions());
  const { memberOf } = useMembers();
  const [open, setOpen] = useState(workspace.start);
  const rows = directOnly ? data.directs : [...data.channels, ...data.directs];
  return (
    <div className="chat-pane">
      <ul className="bg-raised/20 flex flex-col px-2 py-3">
        {rows.map((item) => {
          const person = memberOf(item.people[0] ?? "");
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={item.id === open}
                onClick={() => setOpen(item.id)}
                className={`${rowState(item.id === open, item.unread)} w-full cursor-pointer text-left`}
              >
                {person ? (
                  <Avatar
                    name={person.name}
                    email={person.email}
                    color={person.color}
                    className="size-5"
                  />
                ) : (
                  <Hash className="text-fg-subtle size-4 shrink-0" />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {item.name ?? person?.name}
                </span>
                <NoticeCount count={item.notices} />
              </button>
            </li>
          );
        })}
      </ul>
      <DemoChannel key={open} channelId={open} />
    </div>
  );
}
