import type { HeroScene } from "~/features/landing/hero-script";
import { buttonVariants, cn, inputClasses } from "@soroi/ui";
import { ChevronDown, Play, Square } from "lucide-react";
import { formatClock } from "~/features/clock/duration";
import { plantingPlan } from "~/features/landing/demo-hours";

// The timer of the app, moved by the film.
export function HeroTimer({ scene }: { scene: HeroScene }) {
  const running = scene.ms !== null && !scene.stopped;
  const typed = scene.stopped
    ? ""
    : plantingPlan.description.slice(0, scene.typed);
  return (
    <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="bg-raised/70 rounded-control flex p-0.5 text-sm">
          <span className="rounded-chip bg-surface text-fg px-3 py-1 shadow-sm">
            Timer
          </span>
          <span
            className={cn(
              "rounded-chip text-fg-muted px-3 py-1",
              running && "opacity-50",
            )}
          >
            Add by hand
          </span>
        </div>
        {running ? (
          <span className="text-accent flex items-center gap-2 text-sm font-medium">
            <span className="bg-accent size-2 animate-pulse rounded-full" />
            Running
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <span
          className={cn(
            inputClasses,
            "flex h-11 items-center text-base sm:flex-1",
          )}
        >
          {typed || (
            <span className="text-fg-subtle">What are you working on?</span>
          )}
          {!running && typed ? <span className="trail-caret" /> : null}
        </span>
        <span
          className={cn(
            inputClasses,
            "flex h-11 items-center justify-between sm:w-56",
          )}
        >
          {scene.picked && !scene.stopped ? "Courtyard" : "No project"}
          <ChevronDown className="size-4" />
        </span>
        <div className="flex items-center gap-3 max-sm:justify-end">
          <span
            className={cn(
              "w-24 text-right font-mono text-lg tabular-nums sm:w-28 sm:text-xl",
              running ? "text-fg" : "text-fg-subtle",
            )}
          >
            {formatClock(running ? (scene.ms ?? 0) : 0)}
          </span>
          <span
            className={cn(
              buttonVariants({ variant: running ? "danger" : "primary" }),
              "time-press h-11 w-28",
            )}
            data-pressed={scene.pressed || undefined}
          >
            {running ? (
              <>
                <Square className="fill-current" /> Stop
              </>
            ) : (
              <>
                <Play className="fill-current" /> Start
              </>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
