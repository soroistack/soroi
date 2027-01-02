import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";

// A section looks like a screen on the board: its name and its real width stand over it. The
// one in the middle of the window is selected.
export function FrameSheet({
  name,
  className,
  children,
}: {
  name: string;
  className?: string;
  children?: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [selected, setSelected] = useState(false);

  // effect: only the browser knows the size of the frame and what is in the window.
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const resize = new ResizeObserver(() =>
      setWidth(Math.round(element.offsetWidth)),
    );
    const view = new IntersectionObserver(
      ([entry]) => setSelected(entry?.isIntersecting ?? false),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    resize.observe(element);
    view.observe(element);
    return () => {
      resize.disconnect();
      view.disconnect();
    };
  }, []);

  return (
    <div ref={frame} className={cn("bg-surface shadow-panel", className)}>
      <span
        aria-hidden
        className={cn(
          "text-caption absolute -top-7 -left-1.5 z-6 rounded-md px-1.5 py-0.5 transition-colors duration-150",
          selected ? "bg-select text-white" : "bg-canvas text-fg-muted",
        )}
      >
        {name}
        <span
          className={cn(
            "transition-colors duration-150",
            selected ? "text-white/70" : "text-fg-subtle",
          )}
        >
          {" "}
          {width}
        </span>
      </span>
      {children}
    </div>
  );
}
