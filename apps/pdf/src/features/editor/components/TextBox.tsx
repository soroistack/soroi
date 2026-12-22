import type { Markup } from "~/features/editing/edit-plan";
import type { PageViewport } from "~/features/viewer/pdfjs";
import { useState } from "react";
import { updateMarkup, useEditor } from "~/features/editor/editor-context";

type TextMarkup = Extract<Markup, { kind: "text" }>;

// Writing a text markup. It keeps the text local while typing and saves it as one undo step.
export function TextBox({
  markup,
  viewport,
}: {
  markup: TextMarkup;
  viewport: PageViewport;
}) {
  const { change, setEditingMarkup, scale } = useEditor();
  const [text, setText] = useState(markup.text);
  const [left, baseline] = viewport.convertToViewportPoint(
    markup.x,
    markup.y,
  ) as [number, number];
  const size = markup.size * scale;
  const lines = Math.max(text.split("\n").length, 1);

  function finish() {
    setEditingMarkup(null);
    const value = text.replace(/\s+$/, "");
    change(
      updateMarkup(markup.id, (current) =>
        value ? { ...(current as TextMarkup), text: value } : null,
      ),
    );
  }

  return (
    <textarea
      data-overlay
      autoFocus
      value={text}
      rows={lines}
      onChange={(event) => setText(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (
          event.key === "Escape" ||
          (event.key === "Enter" && !event.shiftKey)
        ) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      placeholder="Type text"
      aria-label="Text on the page"
      className="outline-accent absolute z-20 min-w-32 resize-none overflow-hidden bg-white/80 p-0 outline-2 outline-offset-2"
      style={{
        left,
        top: baseline - size,
        fontSize: size,
        lineHeight: 1.2,
        color: markup.color,
        fontFamily: "Helvetica, Arial, sans-serif",
        width: `${Math.max(...text.split("\n").map((line) => line.length), 8) * 0.6}em`,
      }}
    />
  );
}
