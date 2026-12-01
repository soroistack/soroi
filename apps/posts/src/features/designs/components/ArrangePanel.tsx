import type { Alignment } from "~/features/designs/snap";
import { Button } from "@soroi/ui";
import {
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignCenterHorizontal,
  AlignHorizontalSpaceAround,
  AlignVerticalSpaceAround,
  Copy,
  Trash2,
} from "lucide-react";

const ALIGNMENTS: { to: Alignment; label: string; Icon: typeof Copy }[] = [
  { to: "left", label: "Align left edges", Icon: AlignStartVertical },
  { to: "center", label: "Align centers", Icon: AlignCenterVertical },
  { to: "right", label: "Align right edges", Icon: AlignEndVertical },
  { to: "top", label: "Align tops", Icon: AlignStartHorizontal },
  { to: "middle", label: "Align middles", Icon: AlignCenterHorizontal },
  { to: "bottom", label: "Align bottoms", Icon: AlignEndHorizontal },
];

// Several selected elements: line them up or make their gaps equal.
export function ArrangePanel({
  count,
  onAlign,
  onDistribute,
  onDuplicate,
  onDelete,
}: {
  count: number;
  onAlign: (to: Alignment) => void;
  onDistribute: (axis: "x" | "y") => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-sm font-semibold">{count} elements</h2>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Line up</span>
        <div className="flex flex-wrap gap-1">
          {ALIGNMENTS.map(({ to, label, Icon }) => (
            <Button
              key={to}
              size="icon"
              variant="secondary"
              aria-label={label}
              title={label}
              onClick={() => onAlign(to)}
            >
              <Icon className="size-4" />
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Equal gaps</span>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={count < 3}
            onClick={() => onDistribute("y")}
          >
            <AlignVerticalSpaceAround />
            Top to bottom
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={count < 3}
            onClick={() => onDistribute("x")}
          >
            <AlignHorizontalSpaceAround />
            Left to right
          </Button>
        </div>
        <span className="text-fg-subtle text-2xs">
          Keeps the first and last in place and spaces the rest evenly. Needs
          three or more.
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="ghost" onClick={onDuplicate}>
          <Copy />
          Duplicate
        </Button>
        <Button size="sm" variant="ghost" onClick={onDelete}>
          <Trash2 />
          Delete
        </Button>
      </div>
    </div>
  );
}
