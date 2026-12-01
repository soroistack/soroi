import type { BlockId } from "~/features/designs/adjust";
import { Button, cn } from "@soroi/ui";
import { Eye, EyeOff } from "lucide-react";
import { BLOCK_LABELS } from "~/features/designs/adjust";

// Every block of the design, so a hidden block can still be selected and shown again.
export function BlockList({
  blocks,
  selected,
  hidden,
  onSelect,
  onToggle,
}: {
  blocks: BlockId[];
  selected: BlockId | null;
  hidden: (block: BlockId) => boolean;
  onSelect: (block: BlockId) => void;
  onToggle: (block: BlockId) => void;
}) {
  return (
    <ul className="flex flex-col gap-0.5" aria-label="Blocks">
      {blocks.map((block) => {
        const off = hidden(block);
        return (
          <li key={block} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelect(block)}
              aria-pressed={selected === block}
              className={cn(
                "rounded-chip flex-1 cursor-pointer px-2.5 py-1.5 text-left text-sm transition-colors",
                selected === block
                  ? "bg-accent/10 text-fg font-medium"
                  : "text-fg-muted hover:bg-raised",
                off && "line-through opacity-60",
              )}
            >
              {BLOCK_LABELS[block]}
            </button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={
                off
                  ? `Show ${BLOCK_LABELS[block]}`
                  : `Hide ${BLOCK_LABELS[block]}`
              }
              onClick={() => onToggle(block)}
            >
              {off ? (
                <EyeOff className="size-3.5" />
              ) : (
                <Eye className="size-3.5" />
              )}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
