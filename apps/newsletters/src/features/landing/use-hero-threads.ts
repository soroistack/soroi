import type { RefObject } from "react";
import { useEffect, useState } from "react";

export interface HeroThread {
  id: string;
  d: string;
  end: [number, number];
}

const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const bend = (x2 - x1) * 0.55;
  return `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
};

export function useHeroThreads(
  stage: RefObject<HTMLElement | null>,
  chosen: string,
) {
  const [threads, setThreads] = useState<HeroThread[]>([]);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const find = (name: string) =>
      element.querySelector<HTMLElement>(`[data-thread-${name}]`)!;
    const measure = () => {
      const origin = element.getBoundingClientRect();
      const box = (item: HTMLElement) => {
        const { left, right, top, height } = item.getBoundingClientRect();
        return {
          left: left - origin.left,
          right: right - origin.left,
          middle: top - origin.top + height / 2,
        };
      };
      const ask = box(
        element.querySelector<HTMLElement>(`[data-ask="${chosen}"]`)!,
      );
      const mail = box(find("mail"));
      const head = box(find("head"));
      const rows = [
        ...element.querySelectorAll<HTMLElement>("[data-thread-row]"),
      ].map(box);
      setThreads([
        {
          id: "ask",
          d: curve(ask.right, ask.middle, mail.left, head.middle),
          end: [mail.left, head.middle],
        },
        ...rows.map((row, index) => ({
          id: `row-${index}`,
          d: curve(mail.right, head.middle, row.left, row.middle),
          end: [row.left, row.middle] as [number, number],
        })),
      ]);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    return () => resize.disconnect();
  }, [stage, chosen]);

  return threads;
}
