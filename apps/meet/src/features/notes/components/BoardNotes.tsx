import type { LucideIcon } from "lucide-react";
import type { ItemMark, NotesBlock } from "~/features/notes/board";
import { cn } from "@soroi/ui";
import { Check, CircleHelp, Minus, Square } from "lucide-react";

const MARKS: Record<
  ItemMark,
  { icon: LucideIcon; label?: string; className: string }
> = {
  note: { icon: Minus, className: "text-fg-subtle" },
  decision: { icon: Check, label: "Decision", className: "text-add" },
  todo: { icon: Square, label: "To do", className: "text-accent" },
  question: { icon: CircleHelp, label: "Question", className: "text-plasma" },
};

export function BoardNotes({ block }: { block: NotesBlock }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {block.heading ? (
        <h3 className="text-lg font-semibold wrap-anywhere">{block.heading}</h3>
      ) : null}
      <ul className="flex flex-col gap-2.5">
        {block.items.map((item) => {
          const mark = MARKS[item.mark];
          return (
            <li
              key={`${item.mark}-${item.text}-${item.who ?? ""}`}
              className="animate-pop-in flex gap-3"
            >
              <mark.icon
                aria-label={mark.label}
                aria-hidden={!mark.label}
                className={cn("mt-1 size-4 shrink-0", mark.className)}
              />
              <span className="min-w-0 wrap-anywhere">
                {item.text}
                {item.who ? (
                  <span className="text-fg-muted">, {item.who}</span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
