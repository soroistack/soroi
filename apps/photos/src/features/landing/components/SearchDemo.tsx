import { useState } from "react";
import { cn } from "@soroi/ui";
import { Search } from "lucide-react";
import { searchDemo } from "~/features/landing/demo-search";
import { TileGroup } from "~/features/media/components/TileGroup";
import { countLabel } from "~/features/media/count-label";

const WORDS = ["dachshund", "sea", "flowers", "norway", "october 2023"];

export function SearchDemo() {
  const [text, setText] = useState("dachshund");
  const found = searchDemo(text);
  return (
    <div className="bg-raised/60 rounded-panel flex flex-col gap-4 p-4 sm:p-6">
      <label className="relative block">
        <Search className="text-fg-subtle pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2" />
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Search the demo photos"
          placeholder="Search your photos"
          className="bg-surface rounded-control placeholder:text-fg-subtle focus-visible:shadow-focus h-12 w-full pr-4 pl-12 text-lg outline-none"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {WORDS.map((word) => (
          <button
            key={word}
            type="button"
            aria-pressed={word === text}
            onClick={() => setText(word)}
            className={cn(
              "h-11 cursor-pointer rounded-full px-4 text-sm font-medium transition-colors duration-150 sm:h-9",
              word === text
                ? "bg-accent text-accent-ink"
                : "bg-surface text-fg-muted hover:text-fg hover:bg-accent/15",
            )}
          >
            {word}
          </button>
        ))}
      </div>
      <div
        data-few={found.length < 3 || undefined}
        className="photos-found flex flex-col gap-3"
      >
        <p aria-live="polite" className="text-fg-muted text-sm">
          {found.length > 0
            ? countLabel(found)
            : text.trim()
              ? `Nothing matches “${text.trim()}”.`
              : "A thing, a place, a month or a year."}
        </p>
        <TileGroup items={found} selection={null} />
        {found.length === 1 ? (
          <p className="text-fg-muted text-sm">
            <span className="text-fg font-medium">{found[0]!.description}</span>
            <br />
            {found[0]!.labels.join(", ")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
