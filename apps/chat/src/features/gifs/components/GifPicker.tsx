import type { Gif } from "~/features/gifs/server/klipy";
import { useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useSpaceApi } from "~/features/personal/components/use-space-api";

// KLIPY's trending list mixes in films, sports and holidays. A search for a reaction does not.
const REACTIONS = [
  { label: "Popular", query: "reaction" },
  { label: "Yes", query: "yes" },
  { label: "No", query: "no" },
  { label: "LOL", query: "lol" },
  { label: "Wow", query: "wow" },
  { label: "Thanks", query: "thank you" },
  { label: "Facepalm", query: "facepalm" },
  { label: "Clap", query: "applause" },
  { label: "Shrug", query: "shrug" },
  { label: "Party", query: "celebrate" },
];
const POPULAR = REACTIONS[0]!.query;
const ROW_HEIGHT = 96;

export function GifPicker({
  onPick,
  onClose,
}: {
  onPick: (gif: Gif) => void;
  onClose: () => void;
}) {
  const trpc = useSpaceApi();
  const [text, setText] = useState("");
  const [query, setQuery] = useState(POPULAR);
  const timer = useRef<number>(undefined);
  const gifs = useQuery(
    trpc.gifs.search.queryOptions(
      { query },
      {
        staleTime: 5 * 60 * 1000,
        retry: false,
        placeholderData: keepPreviousData,
      },
    ),
  );

  function search(value: string) {
    setText(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => setQuery(value.trim() || POPULAR),
      300,
    );
  }

  function choose(reaction: string) {
    window.clearTimeout(timer.current);
    setText("");
    setQuery(reaction);
  }

  return (
    <div
      role="dialog"
      aria-label="GIFs"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
      className="rounded-panel bg-surface shadow-menu flex h-105 w-88 max-w-[calc(100vw-1rem)] flex-col overflow-hidden"
    >
      <div className="flex flex-col gap-2 p-2">
        <label className="rounded-control bg-raised/70 focus-within:bg-raised flex h-9 items-center gap-2 px-2.5">
          <Search className="text-fg-subtle size-4 shrink-0" />
          <input
            autoFocus
            value={text}
            maxLength={100}
            placeholder="Search KLIPY"
            aria-label="Search KLIPY"
            onChange={(event) => search(event.target.value)}
            className="placeholder:text-fg-subtle min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        <div className="flex flex-wrap gap-1">
          {REACTIONS.map((reaction) => {
            const active = !text && query === reaction.query;
            return (
              <button
                key={reaction.query}
                type="button"
                aria-pressed={active}
                onClick={() => choose(reaction.query)}
                className={cn(
                  "rounded-chip text-caption h-7 cursor-pointer px-2 font-medium transition-colors",
                  active
                    ? "bg-accent/15 text-accent"
                    : "text-fg-muted hover:bg-raised hover:text-fg",
                )}
              >
                {reaction.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {gifs.isError ? (
          <div className="text-fg-subtle flex flex-col items-center gap-1 py-6 text-sm">
            <p>The GIFs did not load.</p>
            <button
              type="button"
              onClick={() => void gifs.refetch()}
              className="text-accent cursor-pointer font-medium hover:underline"
            >
              Try again
            </button>
          </div>
        ) : gifs.isPending ? (
          <p className="text-fg-subtle py-6 text-center text-sm">
            Loading GIFs
          </p>
        ) : gifs.data.length === 0 ? (
          <p className="text-fg-subtle py-6 text-center text-sm">
            No GIF matches “{query}”.
          </p>
        ) : (
          <div
            className={cn(
              "flex flex-wrap gap-1 transition-opacity",
              gifs.isPlaceholderData && "opacity-50",
            )}
          >
            {gifs.data.map((gif) => (
              <button
                key={gif.id}
                type="button"
                aria-label={gif.title || "GIF"}
                title={gif.title}
                onClick={() => onPick(gif)}
                style={{
                  height: ROW_HEIGHT,
                  flexGrow: gif.ratio,
                  flexBasis: gif.ratio * ROW_HEIGHT,
                }}
                className="rounded-control bg-raised cursor-pointer overflow-hidden transition-opacity hover:opacity-80"
              >
                <picture>
                  <source
                    media="(prefers-reduced-motion: reduce)"
                    srcSet={gif.still}
                  />
                  <img
                    src={gif.preview}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="size-full object-cover"
                  />
                </picture>
              </button>
            ))}
            <span className="grow-99" />
          </div>
        )}
      </div>
      <p className="bg-raised/40 text-caption text-fg-subtle flex h-8 shrink-0 items-center px-3">
        Powered by KLIPY
      </p>
    </div>
  );
}
