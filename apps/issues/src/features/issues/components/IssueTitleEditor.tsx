import { useState } from "react";

export function IssueTitleEditor({
  title,
  onSave,
}: {
  title: string;
  onSave: (title: string) => void;
}) {
  const [value, setValue] = useState(title);
  const commit = () => {
    const next = value.trim();
    if (next && next !== title) onSave(next);
    else setValue(title);
  };
  return (
    <textarea
      value={value}
      rows={1}
      aria-label="Title"
      onChange={(e) => setValue(e.target.value.replace(/\n/g, " "))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") setValue(title);
      }}
      className="font-display field-sizing-content w-full resize-none bg-transparent text-2xl leading-tight font-medium tracking-tight outline-none"
    />
  );
}
