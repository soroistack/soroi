import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AssigneeSelect } from "~/features/conversations/components/AssigneeSelect";
import { ConversationSummary } from "~/features/conversations/components/ConversationSummary";
import { CustomerLine } from "~/features/conversations/components/CustomerLine";
import { MessageItem } from "~/features/conversations/components/MessageItem";
import { ReplyBox } from "~/features/conversations/components/ReplyBox";
import { demoTime } from "~/features/landing/demo-inbox";
import { useDemo } from "~/features/landing/use-demo";
import { useTRPC } from "~/platform/trpc-client";

// The inbox of the app over the demo conversations. The reader answers as Liis.
export function InboxDemo() {
  const { selected, select } = useDemo();
  const trpc = useTRPC();
  const { data: rows } = useSuspenseQuery(
    trpc.conversations.list.queryOptions({}),
  );
  const {
    data: { conversation, messages },
  } = useSuspenseQuery(
    trpc.conversations.get.queryOptions({ number: selected }),
  );
  return (
    <div className="bg-surface rounded-panel overflow-hidden">
      <ul className="bg-raised/50 flex h-68 flex-col gap-0.5 overflow-y-auto p-2">
        {rows.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={item.number === selected}
              onClick={() => select(item.number)}
              className={cn(
                "rounded-control flex w-full cursor-pointer flex-col gap-1 px-3 py-2.5 text-left transition-colors",
                item.number === selected ? "bg-raised" : "hover:bg-raised/60",
              )}
            >
              <ConversationSummary
                item={item}
                time={demoTime(item.lastMessageAt)}
              />
            </button>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="text-fg-subtle px-3 py-8 text-center text-sm">
            No open conversations. All answered.
          </li>
        ) : null}
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-4 pb-2 sm:px-6">
        <div className="min-w-0 flex-1 basis-56">
          <p className="truncate font-semibold">
            <span className="text-fg-subtle font-mono font-normal">
              #{conversation.number}
            </span>{" "}
            {conversation.subject}
          </p>
          <CustomerLine conversation={conversation} />
        </div>
        <AssigneeSelect conversation={conversation} />
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label="Messages"
        className="flex h-64 flex-col-reverse overflow-y-auto sm:h-56"
      >
        <ol
          aria-live="polite"
          className="flex w-full flex-col gap-4 px-4 py-4 sm:px-6"
        >
          {messages.map((item) => (
            <MessageItem
              key={item.id}
              item={item}
              conversation={conversation}
              time={demoTime(item.createdAt)}
            />
          ))}
        </ol>
      </div>
      <ReplyBox key={conversation.number} conversation={conversation} />
    </div>
  );
}
