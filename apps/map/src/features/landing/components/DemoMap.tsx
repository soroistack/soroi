import type { ReactNode } from "react";
import type { MapView, MapViews } from "~/features/landing/demo-map";
import { cn } from "@soroi/ui";

const MEDIA = {
  lg: {
    wide: "(width >= 64rem)",
    wideOnly: "max-lg:hidden",
    compactOnly: "lg:hidden",
  },
  xl: {
    wide: "(width >= 80rem)",
    wideOnly: "max-xl:hidden",
    compactOnly: "xl:hidden",
  },
} as const;

// A still picture of the real map with drawings on top. Both fill the box the same way, so a
// route stays on its streets at every size.
export function DemoMap({
  views,
  wideFrom = "lg",
  className,
  overlay,
  children,
}: {
  views: MapViews;
  wideFrom?: keyof typeof MEDIA;
  className?: string;
  overlay?: ReactNode;
  children?: (view: MapView) => ReactNode;
}) {
  const { wide, compact } = views;
  const media = MEDIA[wideFrom];
  const dark = "(prefers-color-scheme: dark)";
  return (
    <div className={cn("map-window", className)}>
      <picture>
        <source srcSet={wide.dark} media={`${media.wide} and ${dark}`} />
        <source srcSet={wide.light} media={media.wide} />
        <source srcSet={compact.dark} media={dark} />
        <img
          src={compact.light}
          alt=""
          className="absolute inset-0 size-full object-cover lg:object-right-top"
        />
      </picture>
      {children
        ? ([wide, compact] as const).map((view) => (
            <svg
              key={view.width}
              aria-hidden
              viewBox={`0 0 ${view.width} ${view.height}`}
              preserveAspectRatio={
                view === wide ? "xMaxYMin slice" : "xMidYMid slice"
              }
              className={cn(
                "absolute inset-0 size-full",
                view === wide ? media.wideOnly : media.compactOnly,
              )}
            >
              {children(view)}
            </svg>
          ))
        : null}
      {overlay}
    </div>
  );
}
