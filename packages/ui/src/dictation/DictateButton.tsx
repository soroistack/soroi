import { Mic } from "lucide-react";

import { Button } from "../buttons/Button";
import { cn } from "../class-names";
import { useDictation } from "./use-dictation";

// A mic button that types what you say. Phrases go to `onText` as you finish them. The phrase in
// progress floats at the bottom of the screen, so nothing on the page moves. The button renders
// in every browser; where the browser cannot dictate, a click says so.
export function DictateButton({
  onText,
  compact = false,
  className,
}: {
  onText: (text: string) => void;
  compact?: boolean;
  className?: string;
}) {
  const dictation = useDictation(onText);
  const label = dictation.listening ? "Stop dictation" : "Dictate";
  return (
    <span className={cn("inline-flex", className)}>
      <Button
        variant="ghost"
        size={compact ? "icon" : "sm"}
        aria-pressed={dictation.listening}
        aria-label={compact ? label : undefined}
        title={label}
        // Keeps the focus and the cursor in the editor, so the text goes where you were writing.
        onMouseDown={(event) => event.preventDefault()}
        onClick={dictation.listening ? dictation.stop : dictation.start}
        className={cn(
          dictation.listening &&
            "bg-danger/12 text-danger hover:not-disabled:bg-danger/20 hover:not-disabled:text-danger",
        )}
      >
        <Mic className={cn(dictation.listening && "animate-pulse")} />
        {compact ? null : dictation.listening ? "Stop" : "Dictate"}
      </Button>
      {dictation.heard ? (
        <span
          aria-live="polite"
          className="bg-raised text-fg-muted rounded-panel shadow-menu fixed inset-x-4 bottom-4 z-50 mx-auto w-fit max-w-sm truncate px-3 py-2 text-sm"
        >
          {dictation.heard}
        </span>
      ) : null}
    </span>
  );
}
