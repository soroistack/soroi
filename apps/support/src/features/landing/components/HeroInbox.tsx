import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import { AssigneeSelect } from "~/features/conversations/components/AssigneeSelect";
import { ConversationSummary } from "~/features/conversations/components/ConversationSummary";
import { CustomerLine } from "~/features/conversations/components/CustomerLine";
import { MessageItem } from "~/features/conversations/components/MessageItem";
import { ReplyForm } from "~/features/conversations/components/ReplyForm";
import { demoTime, grete, kati, peeter } from "~/features/landing/demo-inbox";
import { answer, question } from "~/features/landing/hero-script";

const nothing = () => undefined;

export function HeroInbox({ scene }: { scene: HeroScene }) {
  const last = scene.answered ? answer : question;
  const asked = {
    ...grete.conversation,
    assigneeId: scene.answered ? grete.conversation.assigneeId : null,
    waiting: !scene.answered,
    preview: last.body,
    lastMessageAt: last.createdAt,
  };
  const rows = [
    { item: asked, here: scene.arrived },
    {
      item: {
        ...peeter.conversation,
        assigneeId: scene.taken ? "jaan" : null,
      },
      here: scene.mailed,
    },
    { item: kati.conversation, here: true },
  ];
  const conversation = scene.opened ? asked : kati.conversation;
  const messages = scene.opened
    ? scene.answered
      ? [question, answer]
      : [question]
    : kati.messages;
  return (
    <div
      data-sheet="hub"
      className="support-inbox rounded-panel bg-surface shadow-menu overflow-hidden"
    >
      <div className="bg-raised/50 flex min-w-0 flex-col px-2 py-3">
        {rows.map(({ item, here }) => (
          <div
            key={item.id}
            data-stop={item === asked ? "row" : undefined}
            data-here={here || undefined}
            className="support-arrival"
          >
            <div className="min-h-0 overflow-hidden">
              <div
                data-taken={
                  (item.number === peeter.conversation.number && scene.taken) ||
                  undefined
                }
                className={cn(
                  "support-row rounded-control flex flex-col gap-1 px-3 py-2.5 transition-colors duration-150",
                  item === conversation && "bg-raised",
                )}
              >
                <ConversationSummary
                  item={item}
                  time={demoTime(item.lastMessageAt)}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex items-center gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">
              <span className="text-fg-subtle font-mono font-normal">
                #{conversation.number}
              </span>{" "}
              {conversation.subject}
            </p>
            <CustomerLine conversation={conversation} />
          </div>
          <div className="max-sm:hidden">
            <AssigneeSelect conversation={conversation} />
          </div>
        </div>
        <ol
          key={conversation.id}
          data-stop={scene.answered ? "answer" : undefined}
          className="support-replies flex flex-1 flex-col gap-4 px-4 py-4 sm:px-6"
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
        <ReplyForm
          conversation={conversation}
          body={scene.answered ? "" : answer.body.slice(0, scene.answering)}
          pending={false}
          onBody={nothing}
          onSend={nothing}
        />
      </div>
    </div>
  );
}
