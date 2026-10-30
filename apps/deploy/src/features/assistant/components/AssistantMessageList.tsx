import type { ChatItem } from "~/features/assistant/assistant";
import { CircleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AssistantApprovalCard } from "~/features/assistant/components/AssistantApprovalCard";
import { AssistantMarkdown } from "~/features/assistant/components/AssistantMarkdown";
import { ToolCallChip } from "~/features/assistant/components/ToolCallChip";
import { listItem } from "~/ui/motion-presets";

interface AssistantMessageListProps {
  items: ChatItem[];
  streaming: boolean;
}

function renderItem(item: ChatItem) {
  switch (item.kind) {
    case "user":
      return (
        <p className="rounded-control bg-raised text-fg ml-auto max-w-[85%] px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">
          {item.text}
        </p>
      );
    case "text":
      return <AssistantMarkdown text={item.text} />;
    case "tool":
      return <ToolCallChip call={item.call} />;
    case "approval":
      return <AssistantApprovalCard planId={item.planId} />;
    case "notice":
      return (
        <p
          role="status"
          className="text-fg-muted flex items-start gap-2 text-sm"
        >
          <CircleAlert
            aria-hidden
            className="text-flare mt-0.5 size-4 shrink-0"
          />
          {item.message}
        </p>
      );
  }
}

export function AssistantMessageList({
  items,
  streaming,
}: AssistantMessageListProps) {
  const last = items.at(-1);
  // The reversed column scrolls from the end, so new text keeps the newest line in view.
  return (
    <div className="flex flex-1 flex-col-reverse overflow-y-auto overscroll-contain">
      <div
        role="log"
        aria-live="polite"
        aria-busy={streaming}
        className="flex flex-col gap-4 px-5 py-4"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.div
              key={item.id}
              variants={listItem}
              initial="hidden"
              animate="visible"
              className="flex flex-col"
            >
              {renderItem(item)}
            </motion.div>
          ))}
        </AnimatePresence>
        {streaming && last?.kind !== "text" ? (
          <p className="text-plasma flex items-center gap-2 text-xs">
            <span className="bg-plasma status-breathe size-1.5 rounded-full" />
            Thinking…
          </p>
        ) : null}
      </div>
    </div>
  );
}
