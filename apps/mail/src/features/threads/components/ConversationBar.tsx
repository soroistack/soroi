import type { ReactNode } from "react";
import { Button } from "@soroi/ui";
import { ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";

export function ConversationBar({
  place,
  onBack,
  onPrevious,
  onNext,
  children,
}: {
  place: { at: number; of: number } | null;
  onBack: () => void;
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-12 w-full max-w-4xl shrink-0 items-center gap-1 px-2 sm:px-6">
      <Button
        size="icon"
        variant="ghost"
        aria-label="Back to the list"
        title="Back to the list, Esc"
        onClick={onBack}
      >
        <ArrowLeft />
      </Button>
      {children}
      <span className="text-fg-subtle text-2xs ml-auto hidden pr-1 font-mono sm:inline">
        {place ? `${place.at} of ${place.of}` : null}
      </span>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Previous conversation"
        title="Previous conversation, K"
        disabled={!onPrevious}
        onClick={onPrevious}
        className="ml-auto sm:ml-0"
      >
        <ChevronUp />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Next conversation"
        title="Next conversation, J"
        disabled={!onNext}
        onClick={onNext}
      >
        <ChevronDown />
      </Button>
    </div>
  );
}
