import type { ContentPart } from "~/features/campaigns/content";
import { Button } from "@soroi/ui";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { PartFields } from "~/features/campaigns/components/PartFields";
import { PART_LABELS } from "~/features/campaigns/content";

export function PartEditor({
  part,
  isFirst,
  isLast,
  onChange,
  onMove,
  onRemove,
}: {
  part: ContentPart;
  isFirst: boolean;
  isLast: boolean;
  onChange: (part: ContentPart) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const label = PART_LABELS[part.kind];
  return (
    <li className="bg-surface/70 rounded-control flex flex-col gap-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption text-fg-muted font-medium">{label}</span>
        <div className="flex">
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Move ${label.toLowerCase()} up`}
            disabled={isFirst}
            onClick={() => onMove(-1)}
          >
            <ArrowUp />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Move ${label.toLowerCase()} down`}
            disabled={isLast}
            onClick={() => onMove(1)}
          >
            <ArrowDown />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Remove ${label.toLowerCase()}`}
            onClick={onRemove}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <PartFields part={part} onChange={onChange} />
    </li>
  );
}
