import { cn } from "@soroi/ui";
import { Pause, Play } from "lucide-react";
import { film } from "~/features/landing/film/film-script";

const { chapters, frames } = film;

export function FilmControls({
  index,
  playing,
  onToggle,
  onSeek,
}: {
  index: number;
  playing: boolean;
  onToggle: () => void;
  onSeek: (index: number) => void;
}) {
  return (
    <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-4 sm:gap-3 sm:px-8 sm:py-5">
      <button
        type="button"
        onClick={onToggle}
        aria-label={playing ? "Pause the film" : "Play the film"}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-(--ink) text-(--mint) transition-opacity duration-150 hover:opacity-85"
      >
        {playing ? (
          <Pause className="size-4" fill="currentColor" />
        ) : (
          <Play className="size-4" fill="currentColor" />
        )}
      </button>
      {chapters.map(({ label, start }, i) => {
        const end = chapters[i + 1]?.start ?? frames.length;
        const active = index >= start && index < end;
        const done =
          index >= end ? 1 : active ? (index - start + 1) / (end - start) : 0;
        return (
          <button
            key={label}
            type="button"
            onClick={() => onSeek(start)}
            aria-current={active || undefined}
            className={cn(
              "flex h-11 flex-1 cursor-pointer flex-col justify-center gap-1.5 text-left text-sm font-semibold transition-opacity duration-150 hover:opacity-100",
              active ? "opacity-100" : "opacity-70",
            )}
          >
            {label}
            <span className="h-1 w-full overflow-hidden rounded-full bg-(--ink)/20">
              <span
                className="block h-full origin-left bg-(--ink) transition-transform duration-200 ease-linear"
                style={{ transform: `scaleX(${done})` }}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}
