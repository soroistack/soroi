import { useMemo, useState, type KeyboardEvent } from "react";
import type { Page } from "../app/types";
import { Kbd } from "../ui/Kbd";
import { fuzzyFilter } from "./fuzzy";
import { buildItems, type PaletteItem } from "./items";
import { closePalette, type PaletteMode } from "./store";

type Props = { page: Page; mode: PaletteMode; repos: string[] | null; files: string[] | null };

const placeholders: Record<PaletteMode, string> = {
  commands: "Type a command or a repository",
  files: "Find a file",
  refs: "Switch branch or tag",
};

export function PaletteDialog({ page, mode, repos, files }: Props) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const all = useMemo(() => buildItems(page, mode, repos, files), [page, mode, repos, files]);
  const items = useMemo(() => fuzzyFilter(all, query, (i) => i.label, mode === "files" ? 50 : 30), [all, query, mode]);
  const loading = (mode === "files" && files === null) || (mode === "commands" && repos === null);

  function run(item: PaletteItem | undefined) {
    if (!item) return;
    const keepsOpen = item.id === "r:find" || item.id === "r:switch";
    if (!keepsOpen) closePalette();
    item.run();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    const down = e.key === "ArrowDown" || (e.ctrlKey && e.key === "n");
    const up = e.key === "ArrowUp" || (e.ctrlKey && e.key === "p");
    if (down || up) {
      e.preventDefault();
      setSelected((s) => (items.length === 0 ? 0 : (s + (down ? 1 : -1) + items.length) % items.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(items[selected]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closePalette();
    }
  }

  let lastGroup = "";
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-24" onMouseDown={closePalette}>
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-line-strong bg-panel shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Command palette"
      >
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholders[mode]}
          className="h-12 w-full border-b border-line bg-transparent px-4 text-base outline-none placeholder:text-faint"
        />
        <ul className="max-h-96 overflow-y-auto py-1.5" role="listbox">
          {items.map((item, i) => {
            const header = item.group !== lastGroup && mode === "commands" ? item.group : null;
            lastGroup = item.group;
            return (
              <li key={item.id}>
                {header && <div className="px-4 pt-2.5 pb-1 text-xs font-medium text-faint">{header}</div>}
                <button
                  role="option"
                  aria-selected={i === selected}
                  onMouseMove={() => setSelected(i)}
                  onClick={() => run(item)}
                  className={`flex h-9 w-full items-center justify-between gap-3 px-4 text-left text-sm ${i === selected ? "bg-hover" : ""} ${mode === "files" ? "font-mono text-xs" : ""}`}
                >
                  <span className="truncate">{item.label}</span>
                  {item.hint && <span className="shrink-0 text-xs text-faint">{item.hint}</span>}
                </button>
              </li>
            );
          })}
          {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">{loading ? "Loading" : "No results"}</li>}
        </ul>
        <div className="flex items-center gap-3 border-t border-line px-4 py-2 text-xs text-faint">
          <span className="flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> to move
          </span>
          <span className="flex items-center gap-1">
            <Kbd>↵</Kbd> to open
          </span>
          <span className="flex items-center gap-1">
            <Kbd>esc</Kbd> to close
          </span>
        </div>
      </div>
    </div>
  );
}
