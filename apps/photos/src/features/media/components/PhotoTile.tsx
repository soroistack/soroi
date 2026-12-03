import type { MediaItem } from "~/features/media/media-item";
import type { Selection } from "~/features/media/use-selection";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Check, FileImage, Heart, Play } from "lucide-react";
import {
  durationLabel,
  mediaUrl,
  tileRatio,
} from "~/features/media/media-item";

export function PhotoTile({
  item,
  selection,
  shareToken,
}: {
  item: MediaItem;
  selection: Selection | null;
  shareToken?: string;
}) {
  const selected = selection?.ids.has(item.id) ?? false;
  const extension = item.fileName.split(".").pop()?.toUpperCase() ?? "";
  return (
    <div
      className="photo-tile group relative"
      style={{ "--ratio": tileRatio(item) } as React.CSSProperties}
    >
      <Link
        to="."
        search={
          ((prev: Record<string, unknown>) => ({
            ...prev,
            photo: item.id,
          })) as never
        }
        resetScroll={false}
        onClick={(event) => {
          // While something is selected, a click selects instead of opening.
          if (!selection?.active) return;
          event.preventDefault();
          selection.toggle(item.id, event.shiftKey);
        }}
        aria-label={item.fileName}
        className={cn(
          "bg-raised block overflow-hidden transition-[scale,border-radius] duration-150 ease-out",
          selected && "rounded-control scale-90",
        )}
      >
        <span
          className="block"
          style={{ paddingBottom: `${100 / tileRatio(item)}%` }}
        />
        {item.hasThumb ? (
          <img
            src={mediaUrl(item.id, "thumb", shareToken)}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <span className="text-fg-subtle absolute inset-0 grid place-items-center">
            <span className="flex flex-col items-center gap-1">
              <FileImage className="size-6" />
              <span className="text-2xs font-mono">{extension}</span>
            </span>
          </span>
        )}
        {item.kind === "video" ? (
          <span className="text-2xs absolute top-1.5 right-1.5 flex items-center gap-1 rounded-full bg-black/55 px-1.5 py-0.5 font-medium text-white tabular-nums">
            <Play className="size-2.5 fill-current" />
            {item.durationMs ? durationLabel(item.durationMs) : null}
          </span>
        ) : null}
        {item.favorite ? (
          <Heart className="absolute bottom-1.5 left-1.5 size-4 fill-white text-white drop-shadow" />
        ) : null}
        <span className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-linear-to-b from-black/35 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
      </Link>
      {selection ? (
        <button
          type="button"
          aria-label={selected ? "Deselect" : "Select"}
          aria-pressed={selected}
          onClick={(event) => selection.toggle(item.id, event.shiftKey)}
          className={cn(
            "absolute top-1.5 left-1.5 grid size-6 cursor-pointer place-items-center rounded-full border-2 transition-opacity",
            selected
              ? "border-accent bg-accent text-accent-ink opacity-100"
              : "border-white/90 bg-black/20 text-transparent opacity-0 group-hover:opacity-100 hover:text-white",
            selection.active && "opacity-100",
          )}
        >
          <Check className="size-3.5" strokeWidth={3} />
        </button>
      ) : null}
    </div>
  );
}
