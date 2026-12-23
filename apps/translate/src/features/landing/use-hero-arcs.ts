import type { RefObject } from "react";
import { useEffect, useState } from "react";

const LIFT = 62;

// The way of the new number from language to language, over the elements with data-hours.
// Side by side it goes over the texts, in a stack it goes straight down.
export function useHeroArcs(row: RefObject<HTMLElement | null>) {
  const [arcs, setArcs] = useState<{ d: string; end: [number, number] }[]>([]);

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const nodes = [...element.querySelectorAll<HTMLElement>("[data-hours]")];
    function measure() {
      const at = element!.getBoundingClientRect();
      const places = nodes.map((node) => {
        const box = node.getBoundingClientRect();
        return {
          x: box.left + box.width / 2 - at.left,
          top: box.top - at.top,
          bottom: box.bottom - at.top,
        };
      });
      setArcs(
        places.slice(1).map((to, i) => {
          const from = places[i]!;
          if (to.top > from.bottom) {
            const bend = (to.top - from.bottom) * 0.6;
            return {
              d: `M${from.x} ${from.bottom}C${from.x} ${from.bottom + bend} ${to.x} ${to.top - bend} ${to.x} ${to.top}`,
              end: [to.x, to.top],
            };
          }
          return {
            d: `M${from.x} ${from.top}C${from.x} ${from.top - LIFT} ${to.x} ${to.top - LIFT} ${to.x} ${to.top}`,
            end: [to.x, to.top],
          };
        }),
      );
    }
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    void document.fonts.ready.then(measure);
    return () => resize.disconnect();
  }, [row]);

  return arcs;
}
