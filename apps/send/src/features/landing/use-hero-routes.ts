import type { RefObject } from "react";
import { useEffect, useState } from "react";

export interface HeroRoute {
  id: string;
  d: string;
  end: [number, number];
}

const HEADER_CENTER = 28;

// The place of an element inside the track. Transforms do not count.
function place(element: HTMLElement, track: HTMLElement) {
  let left = 0;
  let top = 0;
  let node: HTMLElement | null = element;
  while (node && node !== track) {
    left += node.offsetLeft;
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return { left, top };
}

// The way of each envelope: from its row (data-from) at the edge of the log to the header of
// the panel it goes to (data-to).
export function useHeroRoutes(track: RefObject<HTMLElement | null>) {
  const [routes, setRoutes] = useState<HeroRoute[]>([]);

  // effect: only the browser knows where the rows and the panels are.
  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const log = element.querySelector<HTMLElement>('[data-sheet="hub"]')!;
    const rows = [...element.querySelectorAll<HTMLElement>("[data-from]")];
    const measure = () => {
      const x1 = place(log, element).left + log.offsetWidth;
      setRoutes(
        rows.map((row) => {
          const id = row.dataset.from!;
          const panel = place(
            element.querySelector<HTMLElement>(`[data-to="${id}"]`)!,
            element,
          );
          const y1 = place(row, element).top + row.offsetHeight / 2;
          const x2 = panel.left;
          const y2 = panel.top + HEADER_CENTER;
          const bend = (x2 - x1) * 0.6;
          return {
            id,
            d: `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`,
            end: [x2, y2],
          };
        }),
      );
    };
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    resize.observe(log);
    // Rows push each other down when a new one comes in.
    for (const row of element.querySelectorAll(".send-row"))
      resize.observe(row);
    return () => resize.disconnect();
  }, [track]);

  return routes;
}
