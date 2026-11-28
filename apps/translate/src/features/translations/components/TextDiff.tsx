import { wordDiff } from "~/features/translations/word-diff";
import { cn } from "~/ui/class-names";

const PART_CLASSES = {
  same: "",
  added: "rounded-sm bg-add-bg text-add",
  removed: "rounded-sm bg-del-bg text-del line-through decoration-del/60",
} as const;

// Old and new text in one line, with changed words marked. A missing side shows as "empty".
export function TextDiff({
  before,
  after,
  className,
}: {
  before: string | null;
  after: string | null;
  className?: string;
}) {
  if (before === null && after === null) return null;
  if (before === null || after === null) {
    const text = before ?? after ?? "";
    return (
      <span className={cn("break-words whitespace-pre-wrap", className)}>
        <span className={PART_CLASSES[before === null ? "added" : "removed"]}>
          {text}
        </span>
      </span>
    );
  }
  return (
    <span className={cn("break-words whitespace-pre-wrap", className)}>
      {wordDiff(before, after).map((part, index) => (
        <span key={index} className={PART_CLASSES[part.type]}>
          {part.text}
        </span>
      ))}
    </span>
  );
}
