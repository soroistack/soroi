import type { RefObject } from "react";
import { useEffect, useState } from "react";

type Thread = { id: string; d: string; end: [number, number] };

// The place of an element inside root. Transforms do not count, so a sheet that still
// waits in its link already has its final place.
function place(element: HTMLElement, root: HTMLElement) {
  let left = 0;
  let top = 0;
  let node: HTMLElement | null = element;
  while (node && node !== root) {
    left += node.offsetLeft;
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return {
    left,
    top,
    right: left + element.offsetWidth,
    bottom: top + element.offsetHeight,
  };
}

function drawThread(
  id: string,
  link: HTMLElement,
  sheet: HTMLElement,
  root: HTMLElement,
  lane: number,
): Thread {
  const from = place(link, root);
  const to = place(sheet, root);
  const y1 = from.bottom - 1;
  if (link.dataset.exit === "down") {
    const x1 = (from.left + from.right) / 2;
    const x2 = Math.min(Math.max(x1, to.left + 44), to.right - 90);
    const bend = (to.top - y1) * 0.6;
    return {
      id,
      d: `M${x1} ${y1}C${x1} ${y1 + bend} ${x2} ${to.top - bend} ${x2} ${to.top}`,
      end: [x2, to.top],
    };
  }
  const y2 = to.top + 44;
  if (to.left > from.right) {
    const bend = (to.left - from.right) * 0.55;
    return {
      id,
      d: `M${from.left} ${y1}H${from.right}C${from.right + bend} ${y1} ${to.left - bend} ${y2} ${to.left} ${y2}`,
      end: [to.left, y2],
    };
  }
  const gutter = root.offsetWidth - 4 - lane * 4;
  return {
    id,
    d: `M${from.left} ${y1}H${gutter - 8}Q${gutter} ${y1} ${gutter} ${y1 + 8}V${y2 - 8}Q${gutter} ${y2} ${gutter - 8} ${y2}H${to.right}`,
    end: [to.right, y2],
  };
}

// Threads in the accent colour, from every link (data-link) to the sheet it opens (data-sheet).
export function TrailThreads({
  root,
  shown,
}: {
  root: RefObject<HTMLElement | null>;
  // The ids of the drawn threads. Without it, a thread is drawn when its sheet scrolls into view.
  shown?: string[];
}) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [seen, setSeen] = useState<string[]>([]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const pairs = [...element.querySelectorAll<HTMLElement>("[data-link]")].map(
      (link) => ({
        id: link.dataset.link!,
        link,
        sheet: element.querySelector<HTMLElement>(
          `[data-sheet="${link.dataset.link}"]`,
        )!,
      }),
    );
    function measure() {
      setThreads(
        pairs.map(({ id, link, sheet }, lane) => {
          const from = place(link, element!);
          const to = place(sheet, element!);
          sheet.style.setProperty("--from-x", `${from.left - to.left}px`);
          sheet.style.setProperty("--from-y", `${from.top - to.top}px`);
          return drawThread(id, link, sheet, element!, lane);
        }),
      );
    }
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    // A late font moves the links but can leave the section as tall as before.
    for (const { link } of pairs) resize.observe(link);
    const view = new IntersectionObserver(
      (entries) => {
        const ids = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => (entry.target as HTMLElement).dataset.sheet!);
        setSeen((old) => [...new Set([...old, ...ids])]);
      },
      { rootMargin: "0px 0px -20% 0px" },
    );
    for (const { sheet } of pairs) view.observe(sheet);
    return () => {
      resize.disconnect();
      view.disconnect();
    };
  }, [root]);

  const drawn = new Set(shown ?? seen);
  return (
    <svg aria-hidden className="trail-threads">
      {threads.map(({ id, d, end }) => (
        <g key={id} data-thread={id} data-drawn={drawn.has(id) || undefined}>
          <path d={d} pathLength={1} />
          <circle cx={end[0]} cy={end[1]} r="5" />
        </g>
      ))}
    </svg>
  );
}
