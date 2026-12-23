import type { MediaItem } from "~/features/media/media-item";
import type { Selection } from "~/features/media/use-selection";
import { cn } from "@soroi/ui";
import { Check } from "lucide-react";
import { TileGroup } from "~/features/media/components/TileGroup";
import { tileRatio } from "~/features/media/media-item";

export function DaySection({
  label,
  place,
  items,
  selection,
}: {
  label: string;
  place: string | null;
  items: MediaItem[];
  selection: Selection | null;
}) {
  // Short days sit side by side. The width fits the photos at row height, so they need no wrapping.
  const ratios = items.reduce((sum, item) => sum + tileRatio(item), 0);
  const width = `max(12rem, calc(var(--row) * ${ratios.toFixed(3)} + ${items.length - 1} * 0.25rem))`;
  const all = selection
    ? items.every((item) => selection.ids.has(item.id))
    : false;
  return (
    <section
      className="group/day flex max-w-full min-w-0 flex-none flex-col gap-2"
      style={{ width }}
    >
      <h3 className="relative flex h-7 min-w-0 items-center gap-2 text-sm font-medium whitespace-nowrap">
        {selection ? (
          <button
            type="button"
            aria-label={all ? "Deselect this day" : "Select this day"}
            onClick={() =>
              selection.setMany(
                items.map((item) => item.id),
                !all,
              )
            }
            className={cn(
              "absolute -left-6 grid size-5 cursor-pointer place-items-center rounded-full border-2 transition-opacity",
              all
                ? "border-accent bg-accent text-accent-ink"
                : "border-fg-subtle text-transparent opacity-0 group-hover/day:opacity-100",
              selection.active && "opacity-100",
            )}
          >
            <Check className="size-3" strokeWidth={3} />
          </button>
        ) : null}
        {label}
        {place ? (
          <span className="text-fg-subtle truncate font-normal">{place}</span>
        ) : null}
      </h3>
      <TileGroup items={items} selection={selection} />
    </section>
  );
}
