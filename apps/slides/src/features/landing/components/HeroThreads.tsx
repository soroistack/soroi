import type { RefObject } from "react";
import type { HeroField } from "~/features/landing/hero-script";
import { useEffect, useState } from "react";

// Where the words of a field land on the slide.
const PLACES: { field: HeroField; target: string }[] = [
  { field: "title", target: '[data-field="title"]' },
  { field: "data", target: ".c-axis" },
];

type Thread = { field: HeroField; d: string; end: [number, number] };

// Threads from the fields to the words and the chart they become.
export function HeroThreads({
  desk,
  wired,
  hidden,
}: {
  desk: RefObject<HTMLElement | null>;
  wired: HeroField[];
  hidden: boolean;
}) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const count = wired.length;

  // effect: the ends of the threads are known only after layout.
  useEffect(() => {
    const element = desk.current;
    if (!element) return;
    function measure() {
      if (element!.dataset.presenting) return;
      const root = element!.getBoundingClientRect();
      setThreads(
        PLACES.flatMap(({ field, target }) => {
          const from = element!
            .querySelector(`[data-field-of="${field}"] :is(input, textarea)`)
            ?.getBoundingClientRect();
          const to = element!
            .querySelector(`.slides-screen ${target}`)
            ?.getBoundingClientRect();
          if (!from || !to) return [];
          const x1 = from.left - root.left;
          const y1 = from.top + from.height / 2 - root.top;
          const x2 = to.right - root.left + (field === "title" ? 14 : 0);
          const y2 = to.top + to.height / 2 - root.top;
          const bend = (x1 - x2) * 0.5;
          return {
            field,
            d: `M${x1} ${y1}C${x1 - bend} ${y1} ${x2 + bend} ${y2} ${x2} ${y2}`,
            end: [x2, y2] as [number, number],
          };
        }),
      );
    }
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    element.addEventListener("transitionend", measure);
    return () => {
      resize.disconnect();
      element.removeEventListener("transitionend", measure);
    };
  }, [desk, count]);

  return (
    <svg aria-hidden className="slides-threads trail-threads">
      {threads.map(({ field, d, end }) => (
        <g
          key={field}
          data-drawn={(!hidden && wired.includes(field)) || undefined}
        >
          <path d={d} pathLength={1} />
          <circle cx={end[0]} cy={end[1]} r="5" />
        </g>
      ))}
    </svg>
  );
}
