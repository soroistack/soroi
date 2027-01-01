import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import { Inbox } from "lucide-react";
import { AssigneeSelect } from "~/features/conversations/components/AssigneeSelect";
import { ConversationSummary } from "~/features/conversations/components/ConversationSummary";
import { CustomerLine } from "~/features/conversations/components/CustomerLine";
import { MessageItem } from "~/features/conversations/components/MessageItem";
import { ReplyForm } from "~/features/conversations/components/ReplyForm";
import {
  demoTime,
  EVENING,
  grete,
  others,
} from "~/features/landing/demo-inbox";
import { answer, question } from "~/features/landing/hero-script";

const nothing = () => undefined;
const row = "rounded-control flex flex-col gap-1 px-3 py-2.5";

// The inbox of the app. The question comes in at the top, and Liis answers it.
export function HeroInbox({ scene }: { scene: HeroScene }) {
  const now = scene.morning ? undefined : EVENING;
  const last = scene.answered ? answer : question;
  const conversation = {
    ...grete.conversation,
    customerEmail: scene.addressed ? grete.conversation.customerEmail : null,
    assigneeId: scene.answered ? grete.conversation.assigneeId : null,
    waiting: !scene.answered,
    preview: last.body,
  };
  return (
    <div className="rounded-panel bg-surface shadow-menu support-inbox overflow-hidden">
      <div className="bg-raised/50 flex min-w-0 flex-col px-2 py-3">
        <div
          data-stop="row"
          data-here={scene.arrived || undefined}
          className="support-arrival"
        >
          <div className="min-h-0 overflow-hidden">
            <div
              className={cn(
                row,
                "transition-colors duration-150",
                scene.opened && "bg-raised",
              )}
            >
              <ConversationSummary
                item={conversation}
                time={demoTime(last.createdAt, now)}
              />
            </div>
          </div>
        </div>
        {others.map((item) => (
          <div key={item.conversation.id} className={cn(row, "support-others")}>
            <ConversationSummary
              item={item.conversation}
              time={demoTime(item.conversation.lastMessageAt, now)}
            />
          </div>
        ))}
      </div>
      <div className="relative flex min-w-0 flex-col">
        <div
          className={cn(
            "text-fg-muted absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm transition-opacity duration-150",
            scene.opened && "opacity-0",
          )}
        >
          <Inbox className="text-fg-subtle size-8" />
          Pick a conversation.
        </div>
        <div
          className={cn(
            "flex flex-1 flex-col transition-opacity duration-300",
            !scene.opened && "opacity-0",
          )}
        >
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
          <ol className="flex flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
            <MessageItem
              item={question}
              conversation={conversation}
              time={demoTime(question.createdAt, now)}
            />
            <div
              data-stop="answer"
              data-here={scene.answered || undefined}
              className="support-answer"
            >
              <MessageItem
                item={answer}
                conversation={conversation}
                time={demoTime(answer.createdAt)}
              />
            </div>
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
    </div>
  );
}
