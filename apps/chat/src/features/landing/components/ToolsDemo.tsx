import { use, useState } from "react";
import { Button } from "@soroi/ui";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Hash } from "lucide-react";
import { ORDERS, WEB_SHOP } from "~/features/landing/demo-messages";
import { ReceiveContext } from "~/features/landing/receive-context";
import { MessageList } from "~/features/messages/components/MessageList";
import { messagesQuery } from "~/features/messages/messages-query";
import { readSlackPayload } from "~/features/webhooks/slack-payload";
import { useTRPC } from "~/platform/trpc-client";

const FIRST = `{
  "username": "${WEB_SHOP}",
  "text": "Order 1048: kringel for 40, Saturday 10:00"
}`;

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// An incoming webhook of #orders. The payload is read by the same code as on the server.
export function ToolsDemo() {
  const trpc = useTRPC();
  const receive = use(ReceiveContext);
  const { data } = useSuspenseInfiniteQuery(messagesQuery(trpc, ORDERS));
  const [text, setText] = useState(FIRST);
  const [answer, setAnswer] = useState("");

  function send() {
    const payload = parse(text);
    if (payload === null) return setAnswer("invalid_payload");
    const post = readSlackPayload(payload);
    if (!post) return setAnswer("no_text");
    receive(post);
    setAnswer("ok");
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        className="chat-demo flex flex-col gap-2 p-3"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <p className="text-caption text-fg-muted flex min-w-0 gap-2 px-1 font-mono">
          <span className="text-accent font-semibold">POST</span>
          <span className="truncate">/api/hooks/9fKx2mTq7LwZ4sVb8nRc</span>
        </p>
        <textarea
          aria-label="What the web shop posts"
          value={text}
          rows={4}
          spellCheck={false}
          onChange={(event) => {
            setText(event.target.value);
            setAnswer("");
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey))
              return;
            event.preventDefault();
            send();
          }}
          className="rounded-control bg-raised/70 focus-visible:bg-raised text-caption field-sizing-content w-full resize-none p-3 font-mono leading-6 transition-colors outline-none max-sm:text-base"
        />
        <div className="flex items-center justify-between gap-3 pl-1">
          <output className="text-caption text-fg-muted font-mono">
            {answer}
          </output>
          <Button type="submit" variant="primary" size="sm">
            Post it
          </Button>
        </div>
      </form>
      <div className="chat-demo chat-orders flex flex-col">
        <p className="flex h-12 shrink-0 items-center gap-2 px-4">
          <Hash className="text-fg-subtle size-4 shrink-0" />
          <span className="font-display text-sm font-medium tracking-tight">
            orders
          </span>
        </p>
        <MessageList
          messages={data.pages.flatMap((page) => page.messages)}
          readUpTo={null}
        />
      </div>
    </div>
  );
}
