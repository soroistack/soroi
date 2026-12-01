import type { IconName } from "lucide-react/dynamic";
import { useState } from "react";
import { Search } from "lucide-react";
import { LucideIcon } from "~/features/design/components/LucideIcon";
import { useLucideIcons } from "~/features/design/lucide-icons";
import { insertIcon } from "~/features/editor/insert-layers";
import { useEditorStore } from "~/features/editor/use-editor";

const FIRST: IconName[] = [
  "shopping-bag",
  "heart",
  "search",
  "user",
  "menu",
  "x",
  "check",
  "chevron-right",
  "arrow-right",
  "plus",
  "minus",
  "star",
  "map-pin",
  "clock",
  "calendar",
  "phone",
  "mail",
  "settings",
  "bell",
  "home",
  "info",
  "circle-alert",
  "trash-2",
  "pencil",
];

// The lucide set, searchable. A click places the icon; codegen imports it from lucide-react.
export function IconPicker({ onDone }: { onDone: () => void }) {
  const store = useEditorStore();
  const [query, setQuery] = useState("");
  const icons = useLucideIcons();
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const names =
    words.length === 0
      ? FIRST
      : Object.keys(icons ?? {})
          .filter((name) => words.every((word) => name.includes(word)))
          .slice(0, 96);

  return (
    <div
      className="border-line bg-surface shadow-panel animate-pop-in absolute bottom-16 left-1/2 z-30 flex w-80 -translate-x-1/2 flex-col gap-2 rounded-2xl border p-2"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <label className="bg-raised/70 flex h-9 items-center gap-2 rounded-lg px-2.5">
        <Search className="text-fg-subtle size-4" />
        <input
          autoFocus
          value={query}
          placeholder="Search 1,500 icons"
          aria-label="Search icons"
          className="text-fg placeholder:text-fg-subtle min-w-0 flex-1 bg-transparent text-sm outline-none"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onDone();
            if (event.key === "Enter" && names[0]) {
              insertIcon(store, names[0]);
              onDone();
            }
          }}
        />
      </label>
      {names.length === 0 ? (
        <p className="text-fg-subtle px-2 py-4 text-center text-xs">
          No icon matches “{query}”.
        </p>
      ) : (
        <ul className="grid max-h-64 grid-cols-8 gap-0.5 overflow-y-auto">
          {names.map((name) => (
            <li key={name}>
              <button
                type="button"
                title={name}
                className="text-fg hover:bg-raised grid aspect-square w-full cursor-pointer place-items-center rounded-lg"
                onClick={() => {
                  insertIcon(store, name);
                  onDone();
                }}
              >
                <LucideIcon name={name} className="size-4.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
