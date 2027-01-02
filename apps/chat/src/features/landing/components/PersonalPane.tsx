import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { DemoPersonalChat } from "~/features/landing/components/DemoPersonalChat";
import { OSKAR_CHAT } from "~/features/landing/demo-messages";
import { ChatRowBody } from "~/features/personal/components/ChatRowBody";
import { useTRPC } from "~/platform/trpc-client";

export function PersonalPane() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.personal.channels.sidebar.queryOptions(),
  );
  const [open, setOpen] = useState(OSKAR_CHAT);
  const [onList, setOnList] = useState(false);
  return (
    <div data-on-list={onList || undefined} className="chat-pane chat-personal">
      <ul className="bg-raised/20 flex flex-col gap-0.5 overflow-y-auto px-1.5 py-2">
        {data.directs.map((chat) => (
          <li key={chat.id}>
            <button
              type="button"
              aria-pressed={chat.id === open}
              onClick={() => {
                setOpen(chat.id);
                setOnList(false);
              }}
              className="rounded-control hover:bg-raised/70 aria-pressed:bg-accent/15 flex w-full cursor-pointer items-center gap-3 px-2.5 py-2 text-left transition-colors"
            >
              <ChatRowBody chat={chat} />
            </button>
          </li>
        ))}
      </ul>
      <DemoPersonalChat
        key={open}
        channelId={open}
        onBack={() => setOnList(true)}
      />
    </div>
  );
}
