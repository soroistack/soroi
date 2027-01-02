import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { areaLine } from "~/features/landing/area-line";

const HEIGHT = 72;

// A section is the area under a line. The line is flat until the thread brings the reader,
// then it jumps where the thread lands.
export function AreaSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState("");
  const [grown, setGrown] = useState(false);

  // effect: only the browser knows where the thread lands and when the reader arrives.
  useEffect(() => {
    const element = root.current;
    const section = element?.closest<HTMLElement>("[data-sheet]");
    const id = section?.dataset.sheet;
    const link = document.querySelector(`[data-link="${id}"]`);
    if (!element || !section || !id || !link) return;
    const measure = () => {
      const width = element.offsetWidth;
      const at = link.getBoundingClientRect();
      const x = (at.left + at.right) / 2 - element.getBoundingClientRect().left;
      const peak = Math.min(Math.max(x, 44), width - 90);
      setEdge(areaLine(width, HEIGHT, peak, id.length));
    };
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    const view = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setGrown(true);
      },
      { rootMargin: "0px 0px -20% 0px" },
    );
    view.observe(section);
    return () => {
      resize.disconnect();
      view.disconnect();
    };
  }, []);

  return (
    <div ref={root} className="analytics-area">
      <svg
        aria-hidden
        data-grown={grown || undefined}
        className="analytics-edge"
      >
        {edge ? (
          <g>
            <path
              d={`${edge}V${HEIGHT + 1}H0Z`}
              className="analytics-edge-fill"
            />
            <path d={edge} className="analytics-edge-line" />
          </g>
        ) : null}
      </svg>
      <div className={cn("analytics-area-body rounded-b-panel", className)}>
        {children}
      </div>
    </div>
  );
}
