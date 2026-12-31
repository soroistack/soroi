import { shortStamp } from "~/features/clock/format";
import { ConversationHeader } from "~/features/conversations/components/ConversationHeader";
import { MessageItem } from "~/features/conversations/components/MessageItem";
import { ReplyBox } from "~/features/conversations/components/ReplyBox";
import { useConversation } from "~/features/conversations/components/use-conversation";
import { useSession } from "~/features/session/components/use-session";

export function ConversationPage() {
  const { conversation, messages } = useConversation();
  const session = useSession();
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ConversationHeader conversation={conversation} />
      {/* Newest at the bottom; column-reverse opens the page scrolled to it. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
        <ol className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6">
          {messages.map((item) => (
            <MessageItem
              key={item.id}
              item={item}
              conversation={conversation}
              time={shortStamp(item.createdAt, session.timeZone)}
            />
          ))}
        </ol>
      </div>
      <ReplyBox key={conversation.number} conversation={conversation} />
    </div>
  );
}
