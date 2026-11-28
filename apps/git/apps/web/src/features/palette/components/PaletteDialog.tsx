import type { KeyboardEvent } from "react";
import type {
  PaletteActions,
  PaletteContext,
  PaletteItem,
  PaletteMode,
} from "~/features/palette/palette";
import type { PaletteData } from "~/features/palette/results";
import { useMemo, useState } from "react";
import { Highlight } from "~/features/palette/components/Highlight";
import { paletteResults } from "~/features/palette/results";
import { closePalette, searchCode } from "~/features/palette/store";
import { Icon } from "~/ui/Icon";
import { Kbd } from "~/ui/Kbd";
import { noAutofill } from "~/ui/no-autofill";

const placeholders: Record<PaletteMode, string> = {
  commands: "Go to a repository, file, branch or command",
  files: "Find a file",
  refs: "Switch branch or tag",
  code: "Search code",
};

export function PaletteDialog({
  ctx,
  actions,
  mode,
  initialQuery,
  data,
  searching,
}: {
  ctx: PaletteContext;
  actions: PaletteActions;
  mode: PaletteMode;
  initialQuery: string;
  data: PaletteData;
  searching: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [selected, setSelected] = useState(0);
  const items = useMemo(
    () => paletteResults(ctx, actions, mode, query, data),
    [ctx, actions, mode, query, data],
  );
  const loading =
    (mode === "files" && data.files === null) ||
    (mode === "commands" && data.repos === null) ||
    (mode === "code" && searching);
  const empty =
    mode === "code" && query.trim().length < 2
      ? "Type at least 2 characters"
      : loading
        ? "Loading"
        : "No results";
  const repo = ctx.repo;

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
      setSelected((s) =>
        items.length === 0
          ? 0
          : (s + (down ? 1 : -1) + items.length) % items.length,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(items[selected]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closePalette();
    } else if (e.key === "Backspace" && query === "" && mode !== "commands") {
      e.preventDefault();
      actions.open("commands");
    }
  }

  const grouped = mode !== "files" && mode !== "code";
  return (
    <div
      className="bg-scrim fixed inset-0 z-50 flex items-start justify-center px-3 pt-16 backdrop-blur-sm sm:pt-28"
      onMouseDown={closePalette}
    >
      <div
        className="animate-rise-in rounded-panel border-line-strong bg-surface shadow-menu w-full max-w-2xl overflow-hidden border"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Command palette"
      >
        <div className="border-line flex items-center gap-3 border-b px-4">
          <Icon name="search" className="text-accent size-4 shrink-0" />
          {mode !== "commands" && (
            <span className="rounded-chip bg-raised text-caption text-fg-muted shrink-0 px-2 py-0.5">
              {placeholders[mode]}
            </span>
          )}
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
              if (mode === "code") searchCode(ctx, e.target.value);
            }}
            onKeyDown={onKeyDown}
            placeholder={
              mode === "code" && repo
                ? `in ${repo.fullName} at ${repo.ref}`
                : placeholders[mode]
            }
            aria-label={placeholders[mode]}
            {...noAutofill}
            className="text-fg placeholder:text-fg-subtle h-14 w-full min-w-0 bg-transparent text-base outline-none focus-visible:outline-none"
          />
          {loading && query && (
            <span className="bg-accent size-1.5 shrink-0 animate-pulse rounded-full" />
          )}
        </div>
        <ul className="max-h-96 overflow-y-auto p-2" role="listbox">
          {items.map((item, i) => {
            const header =
              grouped && item.group !== items[i - 1]?.group ? item.group : null;
            return (
              <li key={item.id}>
                {header && (
                  <div className="text-fg-subtle px-3 pt-3 pb-1.5 text-xs">
                    {header}
                  </div>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === selected}
                  ref={
                    i === selected
                      ? (el) => el?.scrollIntoView({ block: "nearest" })
                      : undefined
                  }
                  onMouseMove={() => setSelected(i)}
                  onClick={() => run(item)}
                  className={`rounded-control flex h-10 w-full cursor-pointer items-center gap-3 px-3 text-left text-sm transition-colors ${i === selected ? "bg-raised text-fg" : "text-fg-muted"} ${item.mono ? "font-mono text-xs" : ""}`}
                >
                  <span
                    className={`truncate ${item.detail ? "max-w-1/2 shrink-0" : "flex-1"}`}
                  >
                    {item.label}
                  </span>
                  {item.detail && (
                    <span className="text-fg-subtle min-w-0 flex-1 truncate">
                      <Highlight text={item.detail} query={query} />
                    </span>
                  )}
                  {item.hint && (
                    <span className="text-fg-subtle shrink-0 font-mono text-xs">
                      {item.hint}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {items.length === 0 && (
            <li className="text-fg-muted px-4 py-10 text-center text-sm">
              {empty}
            </li>
          )}
        </ul>
        <div className="border-line text-fg-subtle flex items-center gap-4 border-t px-4 py-2.5 text-xs">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> to move
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↵</Kbd> to open
          </span>
          {mode === "commands" && ctx.view.kind === "blob" && (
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
