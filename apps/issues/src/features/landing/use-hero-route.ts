import type { RefObject } from "react";
import { useEffect, useState } from "react";

export interface Slot {
  left: number;
  right: number;
  top: number;
  width: number;
  height: number;
}

export interface HeroRoute {
  slots: Slot[];
  // Where the thread from the title meets the first slot.
  startX: number;
  // How far the board can slide on a screen that is narrower than it.
  hidden: number;
}

// The places of the slots (data-slot) that the new issue passes on the board.
export function useHeroRoute(board: RefObject<HTMLElement | null>) {
  const [route, setRoute] = useState<HeroRoute>({
    slots: [],
    startX: 0,
    hidden: 0,
  });

  // effect: only the browser knows where the slots are, and they move while they open and close.
  useEffect(() => {
    const element = board.current;
    if (!element) return;
    const nodes = [...element.querySelectorAll<HTMLElement>("[data-slot]")];
    const measure = () => {
      const slots = nodes.map((node) => ({
        left: node.offsetLeft,
        right: node.offsetLeft + node.offsetWidth,
        top: node.offsetTop,
        width: node.offsetWidth,
        height: node.offsetHeight,
      }));
      const end = element.querySelector<HTMLElement>('[data-sheet="hub"]');
      const word = document.querySelector('[data-link="hub"]');
      const first = slots[0];
      if (!end || !word || !first) return;
      const at = word.getBoundingClientRect();
      const wordX =
        (at.left + at.right) / 2 - element.getBoundingClientRect().left;
      const left = first.left + end.offsetLeft;
      setRoute({
        slots,
        startX: Math.min(Math.max(wordX, left + 44), first.right - 90),
        hidden: Math.max(
          0,
          element.offsetWidth -
            (element.parentElement?.clientWidth ?? 0) +
            2 * element.offsetLeft,
        ),
      });
    };
    const resize = new ResizeObserver(measure);
    for (const node of [element, ...nodes]) resize.observe(node);
    return () => resize.disconnect();
  }, [board]);

  return route;
}
