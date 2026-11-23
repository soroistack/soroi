import { useMemo, useState, type KeyboardEvent } from "react";
import type { Page } from "../app/types";
import { Icon } from "../ui/Icon";
import { Kbd } from "../ui/Kbd";
import { noAutofill } from "../ui/noAutofill";
import { Highlight } from "./Highlight";
import type { PaletteItem } from "./items";
import { paletteResults, type PaletteData } from "./results";
import { closePalette, openPalette, searchCode, type PaletteMode } from "./store";

type Props = { page: Page; mode: PaletteMode; initialQuery: string; data: PaletteData; searching: boolean };

const placeholders: Record<PaletteMode, string> = {
  commands: "Go to a repository, file, branch or command",
  files: "Find a file",
  refs: "Switch branch or tag",
  code: "Search code",
};

export function PaletteDialog({ page, mode, initialQuery, data, searching }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [selected, setSelected] = useState(0);
  const items = useMemo(() => paletteResults(page, mode, query, data), [page, mode, query, data]);
  const loading =
    (mode === "files" && data.files === null) || (mode === "commands" && data.repos === null) || (mode === "code" && searching);
  const empty = mode === "code" && query.trim().length < 2 ? "Type at least 2 characters" : loading ? "Loading" : "No results";
  const repo = "repo" in page ? page.repo : undefined;

  function run(item: PaletteItem | undefined) {
    if (!item) return;
    if (!item.keepsOpen) closePalette();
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
    } else if (e.key === "Backspace" && query === "" && mode !== "commands") {
      e.preventDefault();
      openPalette("commands");
    }
  }

  let lastGroup = "";
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-scrim px-3 pt-16 backdrop-blur-sm sm:pt-28" onMouseDown={closePalette}>
      <div
        className="w-full max-w-2xl animate-rise-in overflow-hidden rounded-panel border border-line-strong bg-surface shadow-menu"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Command palette"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Icon name="search" className="size-4 shrink-0 text-accent" />
          {mode !== "commands" && (
            <span className="shrink-0 rounded-chip bg-raised px-2 py-0.5 text-caption text-fg-muted">{placeholders[mode]}</span>
          )}
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
              if (mode === "code") searchCode(e.target.value);
            }}
            onKeyDown={onKeyDown}
            placeholder={mode === "code" && repo ? `in ${repo.namespace}/${repo.name} at ${repo.ref}` : placeholders[mode]}
            aria-label={placeholders[mode]}
            {...noAutofill}
            className="h-14 w-full min-w-0 bg-transparent text-base text-fg outline-none placeholder:text-fg-subtle focus-visible:outline-none"
          />
          {loading && query && <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-accent" />}
        </div>
        <ul className="max-h-96 overflow-y-auto p-2" role="listbox">
          {items.map((item, i) => {
            const header = item.group !== lastGroup && mode !== "files" && mode !== "code" ? item.group : null;
            lastGroup = item.group;
            return (
              <li key={item.id}>
                {header && <div className="px-3 pt-3 pb-1.5 text-xs text-fg-subtle">{header}</div>}
                <button
                  role="option"
                  aria-selected={i === selected}
                  ref={i === selected ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                  onMouseMove={() => setSelected(i)}
                  onClick={() => run(item)}
                  className={`flex h-10 w-full cursor-pointer items-center gap-3 rounded-control px-3 text-left text-sm transition-colors ${i === selected ? "bg-raised text-fg" : "text-fg-muted"} ${item.mono ? "font-mono text-xs" : ""}`}
                >
                  <span className={`truncate ${item.detail ? "max-w-1/2 shrink-0" : "flex-1"}`}>{item.label}</span>
                  {item.detail && (
                    <span className="min-w-0 flex-1 truncate text-fg-subtle">
                      <Highlight text={item.detail} query={query} />
                    </span>
                  )}
                  {item.hint && <span className="shrink-0 font-mono text-xs text-fg-subtle">{item.hint}</span>}
                </button>
              </li>
            );
          })}
          {items.length === 0 && <li className="px-4 py-10 text-center text-sm text-fg-muted">{empty}</li>}
        </ul>
        <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-xs text-fg-subtle">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> to move
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↵</Kbd> to open
          </span>
          {mode === "commands" && page.kind === "blob" && (
            <span className="hidden items-center gap-1.5 sm:flex">
              <Kbd>:42</Kbd> for a line
            </span>
          )}
          <span className="ml-auto hidden items-center gap-1.5 sm:flex">
            <Kbd>esc</Kbd> to close
          </span>
        </div>
      </div>
    </div>
  );
}
