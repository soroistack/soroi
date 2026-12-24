import { useState } from "react";
import { Button, matchesText } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { MessageCirclePlus, Search, UserPlus } from "lucide-react";
import { useMembers } from "~/features/members/components/use-members";
import { ChatRow } from "~/features/personal/components/ChatRow";
import { NewChatDialog } from "~/features/personal/components/NewChatDialog";
import { ReceivedRequests } from "~/features/personal/components/ReceivedRequests";
import { useAskToChat } from "~/features/personal/components/use-ask-to-chat";
import { useTRPC } from "~/platform/trpc-client";

export function ChatList() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.personal.channels.sidebar.queryOptions(),
  );
  const { nameOf } = useMembers();
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const ask = useAskToChat(() => setText(""));
  const email = /^\S+@\S+\.\S+$/.test(text.trim()) ? text.trim() : null;
  const chats = data.directs.filter((chat) =>
    matchesText(text, chat.name, ...chat.people.map(nameOf)),
  );
  return (
    <>
      <div className="flex shrink-0 items-center gap-1.5 p-3">
        <label className="bg-raised/70 focus-within:bg-raised rounded-control flex h-10 min-w-0 flex-1 items-center gap-2 px-3 transition-colors">
          <Search className="text-fg-subtle size-4 shrink-0" />
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search or e-mail"
            aria-label="Search chats, or type an e-mail address"
            autoComplete="off"
            className="placeholder:text-fg-subtle min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => setAdding(true)}
          aria-label="New chat"
          title="New chat"
          className="rounded-control text-accent hover:bg-raised grid size-10 shrink-0 cursor-pointer place-items-center transition-colors"
        >
          <MessageCirclePlus className="size-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 pb-3">
        <ReceivedRequests />
        <nav className="flex flex-col gap-0.5" aria-label="Chats">
          {chats.map((chat) => (
            <ChatRow key={chat.id} chat={chat} />
          ))}
        </nav>
        {email ? (
          <button
            type="button"
            disabled={ask.isPending}
            onClick={() => ask.mutate({ email })}
            className="rounded-control hover:bg-raised/70 flex cursor-pointer items-center gap-3 px-2.5 py-2 text-left text-sm transition-colors"
          >
            <span className="bg-accent/15 text-accent grid size-12 shrink-0 place-items-center rounded-full">
              <UserPlus className="size-5" />
            </span>
            <span className="min-w-0 truncate">
              Ask <span className="font-semibold">{email}</span> to chat
            </span>
          </button>
        ) : null}
        {!data.directs.length && !text ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <p className="text-fg-muted text-sm">
              Chat with friends and family here. Your workspaces never see it.
            </p>
            <Button variant="primary" onClick={() => setAdding(true)}>
              New chat
            </Button>
          </div>
        ) : !chats.length && !email ? (
          <p className="text-fg-subtle px-4 py-6 text-center text-sm">
            No chat with this name. Type an exact e-mail address to ask someone
            new.
          </p>
        ) : null}
      </div>
      {adding ? <NewChatDialog onClose={() => setAdding(false)} /> : null}
    </>
  );
}
