import { useState } from "react";

// The sheet's title. It saves when the field loses focus or on Enter.
export function TitleInput({
  title,
  onSave,
}: {
  title: string;
  onSave: (title: string) => void;
}) {
  const [text, setText] = useState(title);
  const [seen, setSeen] = useState(title);
  // Someone else renamed the sheet: show the new title.
  if (seen !== title) {
    setSeen(title);
    setText(title);
  }
  return (
    <input
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        if (text.trim() && text.trim() !== title) onSave(text.trim());
        else setText(title);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setText(title);
          event.currentTarget.blur();
        }
      }}
      aria-label="Sheet title"
      className="hover:border-line-strong focus-visible:border-accent/70 rounded-chip min-w-0 flex-1 border border-transparent bg-transparent px-2 py-1 font-medium outline-none sm:max-w-sm"
    />
  );
}
