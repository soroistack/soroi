import { cn } from "@soroi/ui";
import { NoteText } from "~/features/events/components/NoteText";
import { parseNotes } from "~/features/events/notes-markdown";

const headingSizes = ["text-lg", "text-base"];

// Without onCheck the checkboxes are read-only.
export function NotesView({
  notes,
  onCheck,
}: {
  notes: string;
  onCheck?: (line: number, done: boolean) => void;
}) {
  return (
    <div className="bg-raised/50 rounded-control px-3 py-2 text-sm wrap-anywhere whitespace-pre-wrap">
      {parseNotes(notes).map((line, index) => {
        const text = <NoteText nodes={line.content} />;
        if (line.type === "text")
          return (
            <p key={index} className="min-h-lh">
              {text}
            </p>
          );
        if (line.type === "heading")
          return (
            <div
              key={index}
              role="heading"
              aria-level={Math.min(6, line.level + 2)}
              className={cn(
                "mt-3 mb-1 font-semibold first:mt-0",
                headingSizes[line.level - 1],
              )}
            >
              {text}
            </div>
          );
        const indent = { marginLeft: `${line.indent * 1.25}rem` };
        if (line.type === "item")
          return (
            <div key={index} style={indent} className="flex gap-2">
              <span className="text-fg-muted min-w-4 shrink-0">
                {line.marker}
              </span>
              <span className="min-w-0">{text}</span>
            </div>
          );
        return (
          <label
            key={index}
            style={indent}
            className={cn(
              "flex w-fit items-start gap-2.5 py-1 transition-colors",
              onCheck && "cursor-pointer",
              line.done && "text-fg-muted",
            )}
          >
            <input
              type="checkbox"
              checked={line.done}
              disabled={!onCheck}
              onChange={(event) => onCheck?.(index, event.target.checked)}
              className="accent-accent size-5 shrink-0"
            />
            <span className="min-w-0">{text}</span>
          </label>
        );
      })}
    </div>
  );
}
