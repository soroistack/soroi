import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";

// A section that looks like a slide in the slide list. The one in the middle of the screen is
// the selected one.
export function SlideFrame({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(false);

  // effect: the scroll position is known only to the browser.
  useEffect(() => {
    if (!root.current) return;
    const view = new IntersectionObserver(
      ([entry]) => setSelected(entry?.isIntersecting ?? false),
      { rootMargin: "-45% 0px -45% 0px" },
    );
    view.observe(root.current);
    return () => view.disconnect();
  }, []);

  return (
    <div
      ref={root}
      data-selected={selected || undefined}
      className="slides-frame rounded-panel p-1.5 sm:p-2.5"
    >
      <div className={cn("bg-surface rounded-control", className)}>
        {children}
      </div>
    </div>
  );
}
