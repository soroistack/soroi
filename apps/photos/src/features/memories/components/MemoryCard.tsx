import type { Memory } from "~/platform/router-types";
import { Link } from "@tanstack/react-router";
import { yearsAgoLabel } from "~/features/media/dates";
import { mediaUrl } from "~/features/media/media-item";

export function MemoryCard({ memory }: { memory: Memory }) {
  const cover = memory.items.find((item) => item.hasThumb) ?? memory.items[0];
  return (
    <Link
      to="/memories/$day"
      params={{ day: memory.day }}
      className="rounded-panel bg-raised group relative block aspect-3/4 w-36 shrink-0 overflow-hidden md:w-44"
    >
      {cover?.hasThumb ? (
        <img
          src={mediaUrl(cover.id, "thumb")}
          alt=""
          className="absolute inset-0 size-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
        />
      ) : null}
      <span className="absolute inset-0 bg-linear-to-t from-black/70 via-black/10 to-transparent" />
      <span className="absolute inset-x-3 bottom-3 flex flex-col text-white">
        <span className="font-display text-base font-medium">
          {yearsAgoLabel(memory.years)}
        </span>
        <span className="text-caption text-white/75">
          {memory.items.length} {memory.items.length === 1 ? "photo" : "photos"}
        </span>
      </span>
    </Link>
  );
}
