import type { ReactNode } from "react";
import { SendHorizontal } from "lucide-react";

// The text field of the app as a picture: a script writes in it, or nobody does.
export function ComposerFace({
  placeholder,
  text = "",
  longest = "",
  tools,
}: {
  placeholder: string;
  text?: string;
  // The longest text it gets. It keeps the room for it, so nothing moves while the text grows.
  longest?: string;
  tools: ReactNode;
}) {
  return (
    <div className="rounded-panel bg-raised/70 flex flex-col">
      <p className="grid px-3.5 pt-2.5 pb-1 text-sm leading-6 *:col-start-1 *:row-start-1">
        <span className="invisible">{longest}</span>
        {text ? (
          <span>
            {text}
            <span className="trail-caret" />
          </span>
        ) : (
          <span className="text-fg-subtle">{placeholder}</span>
        )}
      </p>
      <div className="flex items-center justify-between gap-1 p-1.5 pt-0">
        {tools}
        <span
          data-ready={text ? true : undefined}
          className="rounded-control bg-accent text-accent-ink grid size-9 shrink-0 place-items-center opacity-30 transition-opacity data-ready:opacity-100"
        >
          <SendHorizontal className="size-4" />
        </span>
      </div>
    </div>
  );
}
