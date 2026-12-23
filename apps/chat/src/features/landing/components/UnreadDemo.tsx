import { useState } from "react";
import { Avatar } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Hash } from "lucide-react";
import { rowState } from "~/features/channels/components/channel-row";
import { NoticeCount } from "~/features/channels/components/NoticeCount";
import { DemoChannel } from "~/features/landing/components/DemoChannel";
import { KITCHEN, mari } from "~/features/landing/demo-messages";
import { useTRPC } from "~/platform/trpc-client";

export function UnreadDemo() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.channels.sidebar.queryOptions());
  const [open, setOpen] = useState(KITCHEN);
  return (
    <div className="chat-demo chat-unread">
      <ul className="bg-raised/20 flex flex-col px-2 py-3">
        {[...data.channels, ...data.directs].map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={item.id === open}
              onClick={() => setOpen(item.id)}
              className={`${rowState(item.id === open, item.unread)} w-full cursor-pointer text-left`}
            >
              {item.kind === "direct" ? (
                <Avatar
                  name={mari.name}
                  email={mari.email}
                  color={mari.color}
                  className="size-5"
                />
              ) : (
                <Hash className="text-fg-subtle size-4 shrink-0" />
              )}
              <span className="min-w-0 flex-1 truncate">
                {item.name ?? mari.name}
              </span>
              <NoticeCount count={item.notices} />
            </button>
          </li>
        ))}
      </ul>
      <DemoChannel key={open} channelId={open} />
    </div>
  );
}
