import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";

const CORNERS = ["nw", "ne", "sw", "se"];

// A section that is an artboard. It comes in a little off, snaps to the edge, and is selected
// while it is in the middle of the screen, with its real size on the badge.
export function ArtboardSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState("");
  const [arrived, setArrived] = useState(false);
  const [selected, setSelected] = useState(false);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const resize = new ResizeObserver(() =>
      setSize(`${element.offsetWidth} × ${element.offsetHeight}`),
    );
    resize.observe(element);
    const edge = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) setArrived(true);
    });
    edge.observe(element);
    const middle = new IntersectionObserver(
      ([entry]) => setSelected(entry?.isIntersecting ?? false),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    middle.observe(element);
    return () => {
      resize.disconnect();
      edge.disconnect();
      middle.disconnect();
    };
  }, []);

  return (
    <div
      ref={root}
      data-arrived={arrived || undefined}
      data-selected={selected || undefined}
      className={cn("posts-board bg-surface", className)}
    >
      {children}
      {CORNERS.map((corner) => (
        <span
          key={corner}
          aria-hidden
          data-corner={corner}
          className="posts-corner"
        />
      ))}
      <span aria-hidden className="posts-measure guide-badge tabular-nums">
        {size}
      </span>
    </div>
  );
}
