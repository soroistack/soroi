import type { ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "~/ui/Button";

// The bar over one screen at full size.
export function ScreenBar({
  title,
  details,
  place,
  onBack,
  onPrevious,
  onNext,
  actions,
}: {
  title: ReactNode;
  details: string;
  place: string;
  onBack: () => void;
  // Left out on the first and on the last screen.
  onPrevious?: () => void;
  onNext?: () => void;
  actions?: ReactNode;
}) {
  return (
    <div className="bg-surface flex h-12 shrink-0 items-center gap-3 px-3">
      <Button
        size="icon"
        variant="ghost"
        title="Back to the board (Esc)"
        onClick={onBack}
      >
        <ArrowLeft />
      </Button>
      <div className="flex min-w-0 flex-col">
        {title}
        <p className="text-fg-subtle text-2xs truncate">{details}</p>
      </div>
      <div className="ml-auto flex items-center gap-1">
        <span className="text-fg-subtle text-caption mr-1 font-mono whitespace-nowrap tabular-nums">
          {place}
        </span>
        <Button
          size="icon"
          variant="ghost"
          title="Previous screen (Left)"
          disabled={!onPrevious}
          onClick={onPrevious}
        >
          <ChevronLeft />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          title="Next screen (Right)"
          disabled={!onNext}
          onClick={onNext}
        >
          <ChevronRight />
        </Button>
        {actions}
      </div>
    </div>
  );
}
