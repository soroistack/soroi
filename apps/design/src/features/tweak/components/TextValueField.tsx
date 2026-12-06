import { useState } from "react";

// A CSS value with its unit, like "640px", "60%" or "auto". Empty removes the tweak.
export function TextValueField({
  label,
  value,
  placeholder,
  onCommit,
}: {
  label: string;
  value: string;
  placeholder: string;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit(text: string) {
    setDraft(null);
    const clean = /^\d+(\.\d+)?$/.test(text.trim())
      ? `${text.trim()}px`
      : text.trim();
    if (clean !== value) onCommit(clean);
  }

  return (
    <label className="bg-raised focus-within:bg-surface focus-within:shadow-focus rounded-chip flex h-7 min-w-0 items-center gap-2 px-2">
      <span className="text-fg-subtle text-2xs shrink-0 select-none">
        {label}
      </span>
      <input
        aria-label={label}
        value={draft ?? value}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit(event.currentTarget.value);
          if (event.key === "Escape") setDraft(null);
        }}
        className="text-caption placeholder:text-fg-subtle w-full min-w-0 bg-transparent font-mono outline-none"
      />
    </label>
  );
}
