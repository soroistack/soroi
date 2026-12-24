import type { RefObject } from "react";
import { useEffect, useState } from "react";
import { BUSY_DAY } from "~/features/landing/demo-sites";

interface Places {
  link: { left: number; right: number; bottom: number };
  // The bottom middle of the name in the link.
  name: { x: number; y: number };
  plot: { right: number; top: number; height: number };
}

// The way from the shared link (data-visit-link) to the end of the line in the chart (data-plot).
export function useVisitPath(
  stage: RefObject<HTMLElement | null>,
  today: number,
) {
  const [places, setPlaces] = useState<Places | null>(null);

  // effect: only the browser knows where the link and the chart are.
  useEffect(() => {
    const root = stage.current;
    const link = root?.querySelector("[data-visit-link]");
    const name = root?.querySelector('[data-link="site"]');
    const plot = root?.querySelector("[data-plot] svg");
    if (!root || !link || !name || !plot) return;
    const measure = () => {
      const at = root.getBoundingClientRect();
      const from = link.getBoundingClientRect();
      const named = name.getBoundingClientRect();
      const to = plot.getBoundingClientRect();
      setPlaces({
        link: {
          left: from.left - at.left,
          right: from.right - at.left,
          bottom: from.bottom - at.top,
        },
        name: {
          x: (named.left + named.right) / 2 - at.left,
          y: named.bottom - at.top - 1,
        },
        plot: {
          right: to.right - at.left,
          top: to.top - at.top,
          height: to.height,
        },
      });
    };
    const resize = new ResizeObserver(measure);
    resize.observe(root);
    resize.observe(link);
    return () => resize.disconnect();
  }, [stage]);

  if (!places) return null;
  const { link, name, plot } = places;
  const y1 = link.bottom - 1;
  const x2 = plot.right;
  const y2 = plot.top + plot.height * (1 - today / BUSY_DAY);
  // On a phone the post is above the chart.
  if (link.left < x2) {
    const half = (name.y + y2) / 2;
    return {
      d: `M${name.x} ${name.y}C${name.x} ${half} ${x2} ${half} ${x2} ${y2}`,
      x2,
      y2,
    };
  }
  const bend = (link.left - x2) * 0.6;
  return {
    d: `M${link.right} ${y1}H${link.left}C${link.left - bend} ${y1} ${x2 + bend} ${y2} ${x2} ${y2}`,
    x2,
    y2,
  };
}
