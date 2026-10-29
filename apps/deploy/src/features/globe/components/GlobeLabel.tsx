import type { Ref } from "react";
import type { GlobeLocation } from "~/features/globe/globe";
import { LABEL_SIDE } from "~/features/globe/globe";
import { cn } from "~/ui/class-names";

interface GlobeLabelProps {
  location: GlobeLocation;
  hovered: boolean;
  ref: Ref<HTMLDivElement>;
}

export function GlobeLabel({ location, hovered, ref }: GlobeLabelProps) {
  const left = LABEL_SIDE[location.code] === "left";

  return (
    <div
      ref={ref}
      className="pointer-events-none absolute top-0 left-0 opacity-0 will-change-transform"
    >
      <div
        className={cn(
          "flex w-max -translate-y-1/2 flex-col",
          left ? "-translate-x-[calc(100%+14px)] items-end" : "translate-x-3.5",
        )}
      >
        <span
          className={cn(
            "rounded-chip px-1.5 py-0.5 font-mono text-[11px] leading-none transition-colors duration-150",
            hovered ? "bg-ion text-ion-ink" : "bg-canvas/70 text-fg",
          )}
        >
          {location.code}
        </span>
        {hovered ? (
          <span className="glass rounded-control mt-1.5 flex flex-col gap-0.5 px-2.5 py-2 text-xs">
            <span className="text-fg">
              {location.city}, {location.country}
            </span>
            <span className="text-fg-muted font-mono">
              {location.satellites} in orbit
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
