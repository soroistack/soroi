import type { Markup } from "~/features/editing/edit-plan";
import type { PageViewport } from "~/features/viewer/pdfjs";
import { useState } from "react";
import { NOTE_SIZE } from "~/features/editing/edit-plan";
import { updateMarkup, useEditor } from "~/features/editor/editor-context";
import {
  NOTE_BUBBLE_WIDTH,
  noteBubbleLeft,
} from "~/features/editor/note-position";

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
  const [iconLeft, iconTop] = viewport.convertToViewportPoint(
    markup.x,
    markup.y + NOTE_SIZE,
  ) as [number, number];
  const iconSize = NOTE_SIZE * viewport.scale;
  // Notes in the right half open to the left, so the bubble stays on the page.
  const beside =
    iconLeft > viewport.width / 2
      ? iconLeft - 6 - NOTE_BUBBLE_WIDTH
      : iconLeft + iconSize + 6;
  const left = noteBubbleLeft(beside, viewport.width);
  // A page too narrow for that gets the bubble under the icon, so it does not cover it.
  const top = left === beside ? iconTop : iconTop + iconSize + 6;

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
      className="rounded-control bg-surface shadow-menu absolute z-20 flex flex-col gap-1 p-2"
      style={{ left, top, width: NOTE_BUBBLE_WIDTH }}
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
