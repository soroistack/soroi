import type { Markup } from "~/features/editing/edit-plan";
import type { PageViewport } from "~/features/viewer/pdfjs";
import { useState } from "react";
import { NOTE_SIZE } from "~/features/editing/edit-plan";
import { updateMarkup, useEditor } from "~/features/editor/editor-context";

type NoteMarkup = Extract<Markup, { kind: "note" }>;

// The text of a note, next to its icon. An empty note goes away when it closes.
export function NoteBubble({
  markup,
  viewport,
  editing,
}: {
  markup: NoteMarkup;
  viewport: PageViewport;
  editing: boolean;
}) {
  const { change, setEditingMarkup, setSelectedMarkup } = useEditor();
  const [text, setText] = useState(markup.text);
  const [iconLeft, top] = viewport.convertToViewportPoint(
    markup.x,
    markup.y + NOTE_SIZE,
  ) as [number, number];
  const iconRight = iconLeft + NOTE_SIZE * viewport.scale;
  // Notes in the right half open to the left, so the bubble stays on the page.
  const toLeft = iconLeft > viewport.width / 2;

  function finish() {
    setEditingMarkup(null);
    const value = text.trim();
    if (value && value === markup.text) return;
    change(
      updateMarkup(markup.id, (current) =>
        value ? { ...(current as NoteMarkup), text: value } : null,
      ),
    );
    if (!value) setSelectedMarkup(null);
  }

  return (
    <div
      data-overlay
      className="rounded-control bg-surface shadow-menu absolute z-20 flex w-60 flex-col gap-1 p-2"
      style={
        toLeft
          ? { right: viewport.width - iconLeft + 6, top }
          : { left: iconRight + 6, top }
      }
    >
      <textarea
        autoFocus={editing}
        value={text}
        rows={4}
        onFocus={() => setEditingMarkup(markup.id)}
        onChange={(event) => setText(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") event.currentTarget.blur();
        }}
        placeholder="Write a note"
        aria-label="Note"
        className="bg-raised rounded-chip w-full resize-none p-2 text-sm outline-none"
      />
      <span className="text-caption text-fg-subtle">
        Other PDF viewers show it as a comment.
      </span>
    </div>
  );
}
