import { useLayoutEffect, useRef, useState } from "react";
import { skipToken, useQuery } from "@tanstack/react-query";
import { MessageCircle, X } from "lucide-react";
import { ChatWindow } from "~/features/landing/components/ChatWindow";
import { SaunaNight } from "~/features/landing/components/SaunaNight";
import { useDemo } from "~/features/landing/use-demo";
import { useMembers } from "~/features/members/components/use-members";
import { useTRPC } from "~/platform/trpc-client";

const EXAMPLE = "Is there a shop nearby that sells birch whisks?";

// The chat on the customer's site. The reader writes in it, and the question goes to the demo inbox.
export function ChatDemo() {
  const demo = useDemo();
  const trpc = useTRPC();
  const { nameOf } = useMembers();
  const { data } = useQuery(
    trpc.conversations.get.queryOptions(
      demo.chat ? { number: demo.chat } : skipToken,
    ),
  );
  const [open, setOpen] = useState(true);
  const [draft, setDraft] = useState(EXAMPLE);
  const [email, setEmail] = useState("");
  const [seen, setSeen] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const messages = (data?.messages ?? []).map((item) => ({
    ...item,
    name: item.authorId ? nameOf(item.authorId) : "",
  }));
  const answers = messages.filter((item) => item.author === "team").length;
  const unread = open ? 0 : answers - seen;

  // effect: the newest message stays in view, like in the widget.
  useLayoutEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length, open]);

  function send() {
    if (!draft.trim()) return;
    demo.writeInChat(draft);
    setDraft("");
    setEmail("");
  }

  return (
    <div className="rounded-panel relative h-140 overflow-hidden">
      <SaunaNight />
      {open ? (
        <div className="support-pop absolute inset-x-3 top-32 bottom-22 ml-auto max-w-95 sm:right-5">
          <ChatWindow
            list={list}
            messages={messages}
            closed={data?.conversation.status === "closed"}
            draft={draft}
            onDraft={setDraft}
            onSend={send}
            email={data?.conversation.customerEmail ? null : email}
            onEmail={setEmail}
            onSaveEmail={() => demo.chat && demo.leaveEmail(demo.chat, email)}
          />
        </div>
      ) : null}
      <button
        type="button"
        aria-label={open ? "Close the chat" : "Open the chat"}
        onClick={() => {
          setSeen(answers);
          setOpen(!open);
        }}
        className="support-launcher absolute right-3 bottom-4 sm:right-5"
      >
        {open ? <X className="size-6" /> : <MessageCircle className="size-6" />}
        {unread > 0 ? <span>{unread}</span> : null}
      </button>
    </div>
  );
}
