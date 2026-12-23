import type { RefObject } from "react";
import type { SearchResult } from "~/features/editor/use-search";
import { Button, cn, isFindShortcut } from "@soroi/ui";
import { ChevronDown, ChevronUp, X } from "lucide-react";

// Find in the text of every page. Enter goes to the next match, Shift+Enter to the one before.
export function SearchPanel({
  inputRef,
  focus = true,
  query,
  onQuery,
  results,
  searching,
  active,
  onPick,
  onClose,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  focus?: boolean;
  query: string;
  onQuery: (value: string) => void;
  results: SearchResult[];
  searching: boolean;
  active: number | null;
  onPick: (position: number) => void;
  onClose: () => void;
}) {
  const step = (by: number) => {
    if (results.length === 0) return;
    onPick(((active ?? -1) + by + results.length) % results.length);
  };
  return (
    <aside
      aria-label="Search"
      className="bg-surface flex w-72 shrink-0 flex-col gap-2 overflow-hidden p-3"
    >
      <div className="flex items-center gap-1">
        <input
          ref={inputRef}
          autoFocus={focus}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (isFindShortcut(event)) {
              event.preventDefault();
              event.currentTarget.select();
            }
            if (event.key === "Enter") {
              event.preventDefault();
              step(event.shiftKey ? -1 : 1);
            }
            if (event.key === "Escape") onClose();
          }}
          placeholder="Find in the PDF"
          aria-label="Find in the PDF"
          className="bg-raised rounded-control h-9 min-w-0 flex-1 px-3 text-sm outline-none"
        />
        <Button
          size="icon"
          variant="ghost"
          aria-label="Previous match"
          onClick={() => step(-1)}
        >
          <ChevronUp />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Next match"
          onClick={() => step(1)}
        >
          <ChevronDown />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Close search"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      <p className="text-caption text-fg-subtle px-1" aria-live="polite">
        {!query.trim()
          ? "Searches the text of every page."
          : searching && results.length === 0
            ? "Searching…"
            : results.length === 0
              ? "No matches. Scanned pages have no text to search."
              : `${active !== null ? `${active + 1} of ` : ""}${results.length} ${results.length === 1 ? "match" : "matches"}`}
      </p>
      <ul className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto">
        {results.slice(0, 500).map((result) => (
          <li key={result.position}>
            <button
              type="button"
              onClick={() => onPick(result.position)}
              className={cn(
                "rounded-chip flex w-full cursor-pointer flex-col gap-0.5 px-2 py-1.5 text-left transition-colors",
                result.position === active ? "bg-accent/20" : "hover:bg-raised",
              )}
            >
              <span className="text-caption text-fg-subtle">
                Page {result.pageNumber}
              </span>
              <span className="line-clamp-2 text-sm">{result.excerpt}</span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
