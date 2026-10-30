import { useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { prefetchAssistant } from "~/features/assistant/assistant-prefetch";
import {
  toggleAssistant,
  useAssistantPanel,
} from "~/features/assistant/assistant-store";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Kbd } from "~/ui/Kbd";
import { Tooltip } from "~/ui/Tooltip";

export function AssistantButton() {
  const { open } = useAssistantPanel();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return (
    <Tooltip
      side="bottom"
      content={
        <span className="flex items-center gap-1.5">
          Ask Orbit <Kbd>⌘</Kbd>
          <Kbd>J</Kbd>
        </span>
      }
    >
      <button
        type="button"
        onClick={toggleAssistant}
        {...prefetchOnIntent(() => prefetchAssistant(queryClient, trpc))}
        aria-label="Ask Orbit assistant"
        aria-expanded={open}
        aria-keyshortcuts="Meta+J Control+J"
        data-open={open}
        className="rounded-control border-line bg-raised/40 text-fg-muted hover:border-plasma/50 hover:text-plasma data-[open=true]:border-plasma/60 data-[open=true]:bg-plasma/10 data-[open=true]:text-plasma grid size-9 cursor-pointer place-items-center border transition-[border-color,background-color,color] duration-150"
      >
        <Sparkles className="size-4" />
      </button>
    </Tooltip>
  );
}
