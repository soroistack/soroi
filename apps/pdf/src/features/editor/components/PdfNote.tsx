import type { Box } from "~/features/editor/form-annotations";
import { useState } from "react";
import { StickyNote } from "lucide-react";

// A note the PDF already has. It shows its text on hover and on click.
export function PdfNote({ text, box }: { text: string; box: Box }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      data-overlay
      className="absolute z-10"
      style={{ left: box.left, top: box.top }}
    >
      <button
        type="button"
        title={text}
        aria-label="Note in the PDF"
        onClick={() => setOpen((value) => !value)}
        className="flex size-5 cursor-pointer items-center justify-center opacity-0 hover:opacity-100"
      >
        <StickyNote className="size-4 text-amber-600" />
      </button>
      {open ? (
        <p className="rounded-control bg-surface shadow-menu absolute top-6 left-0 w-60 p-3 text-sm whitespace-pre-wrap">
          {text}
        </p>
      ) : null}
    </div>
  );
}
