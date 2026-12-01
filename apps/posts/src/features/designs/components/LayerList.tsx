import type { DesignNode } from "~/features/designs/spec";
import { Button, cn } from "@soroi/ui";
import { Circle, Eye, EyeOff, Square, Type } from "lucide-react";
import { nodeLabel } from "~/features/designs/editor-ops";

// Every element, front first, so hidden or covered ones stay reachable.
export function LayerList({
  nodes,
  selected,
  onSelect,
  onToggleHidden,
}: {
  nodes: DesignNode[];
  selected: string[];
  onSelect: (id: string, add: boolean) => void;
  onToggleHidden: (id: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-0.5" aria-label="Layers">
      {[...nodes].reverse().map((node) => {
        const Icon =
          node.type === "text"
            ? Type
            : node.shape === "ellipse"
              ? Circle
              : Square;
        const on = selected.includes(node.id);
        return (
          <li key={node.id} className="flex items-center gap-1">
            <button
              type="button"
              onClick={(event) => onSelect(node.id, event.shiftKey)}
              aria-pressed={on}
              className={cn(
                "rounded-chip flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-sm transition-colors",
                on
                  ? "bg-accent/10 text-fg font-medium"
                  : "text-fg-muted hover:bg-raised",
                node.hidden && "opacity-50",
              )}
            >
              <Icon className="text-fg-subtle size-3.5 shrink-0" />
              <span className="truncate">{nodeLabel(node)}</span>
            </button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={
                node.hidden
                  ? `Show ${nodeLabel(node)}`
                  : `Hide ${nodeLabel(node)}`
              }
              onClick={() => onToggleHidden(node.id)}
            >
              {node.hidden ? (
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
