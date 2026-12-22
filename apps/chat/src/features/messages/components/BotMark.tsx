import { Bot } from "lucide-react";

export function BotMark() {
  return (
    <span
      title="Posted by a webhook"
      className="text-fg-subtle text-2xs flex items-center gap-1 self-center font-medium"
    >
      <Bot className="size-3.5" />
      Bot
    </span>
  );
}
