import { Pause, Play, RotateCcw } from "lucide-react";

import type { useFrames } from "./use-frames";

export function TrailReplay({ film, again }: { film: ReturnType<typeof useFrames>; again: string }) {
  const Icon = film.ended ? RotateCcw : film.playing ? Pause : Play;
  return (
    <button
      type="button"
      onClick={film.ended ? () => film.playFrom(0) : film.toggle}
      className="text-fg-muted hover:text-fg mt-4 flex h-11 cursor-pointer items-center gap-2 text-sm font-medium transition-colors duration-150"
    >
      <Icon className="size-4" />
      {film.ended ? again : film.playing ? "Pause" : "Play"}
    </button>
  );
}
