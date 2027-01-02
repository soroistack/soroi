import { useSuspenseQuery } from "@tanstack/react-query";
import { MessageItem } from "~/features/conversations/components/MessageItem";
import { MailCard } from "~/features/landing/components/MailCard";
import { MailReply } from "~/features/landing/components/MailReply";
import { demoTime, kati } from "~/features/landing/demo-inbox";
import { useDemo } from "~/features/landing/use-demo";
import { useMembers } from "~/features/members/components/use-members";
import { useTRPC } from "~/platform/trpc-client";

// The last answer as the customer gets it. A reply shows up in the conversation under it.
export function MailDemo() {
  const { mailed, replyByEmail } = useDemo();
  const trpc = useTRPC();
  const { nameOf } = useMembers();
  const {
    data: { conversation, messages },
  } = useSuspenseQuery(trpc.conversations.get.queryOptions({ number: mailed }));
  const answer = messages.filter((item) => item.emailedAt).at(-1);
  if (!answer) return null;
  return (
    <div className="bg-raised/60 rounded-panel flex flex-col gap-6 p-4 sm:p-6">
      <MailCard
        subject={conversation.subject}
        time={demoTime(answer.createdAt)}
        body={answer.body}
        author={nameOf(answer.authorId)}
      >
        <MailReply
          key={mailed}
          example={
            mailed === kati.conversation.number
              ? "Then three towels for Saturday, please."
              : ""
          }
          onSend={(body) => replyByEmail(mailed, body)}
        />
      </MailCard>
      <div className="flex min-h-60 flex-col gap-4 sm:px-2">
        <p className="text-fg-muted text-sm">
          <span className="font-mono">#{conversation.number}</span> in the inbox
        </p>
        <ol aria-live="polite" className="support-replies flex flex-col gap-4">
          {messages.slice(messages.indexOf(answer)).map((item) => (
            <MessageItem
              key={item.id}
              item={item}
              conversation={conversation}
              time={demoTime(item.createdAt)}
            />
          ))}
        </ol>
      </div>
    </div>
  );
}
