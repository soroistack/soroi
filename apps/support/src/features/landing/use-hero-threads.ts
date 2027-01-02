import type { RefObject } from "react";
import type { HeroScene } from "~/features/landing/hero-script";
import { useEffect, useState } from "react";

export interface HeroThread {
  id: string;
  d: string;
  end: [number, number];
}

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
  const { offsetWidth: width, offsetHeight: height } = element;
  return { left, top, right: left + width, bottom: top + height, height };
}

// The way of the conversation over the desk: the question goes right into the inbox, the
export function useHeroThreads(
  track: RefObject<HTMLElement | null>,
  { asked, answered }: HeroScene,
) {
  const [threads, setThreads] = useState<HeroThread[]>([]);

  // effect: only the browser knows where the messages are.
  useEffect(() => {
    const element = track.current;
    if (!element || !asked) return;
    const stops = [
      '[data-stop="question"]',
      '[data-stop="row"]',
      '[data-stop="answer"] > li:last-child .rounded-panel',
      '[data-stop="reply"]',
    ].map((stop) => element.querySelector<HTMLElement>(stop));
    const measure = () => {
      const [question, row, answer, reply] = stops.map(
        (stop) => stop && place(stop, element),
      );
      const next: HeroThread[] = [];
      if (question && row) {
        const y1 = question.top + question.height / 2;
        const y2 = row.top + 42;
        const bend = (row.left - question.right) * 0.55;
        next.push({
          id: "question",
          d: `M${question.right} ${y1}C${question.right + bend} ${y1} ${row.left - bend} ${y2} ${row.left} ${y2}`,
          end: [row.left, y2],
        });
      }
      if (answer && reply) {
        const x1 = answer.left + 44;
        const y2 = reply.top + reply.height / 2;
        const back = (x1 - reply.right) * 0.5;
        next.push({
          id: "answer",
          d: `M${x1} ${answer.bottom}C${x1} ${y2} ${x1 - back} ${y2} ${reply.right} ${y2}`,
          end: [reply.right, y2],
        });
      }
      setThreads(next);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    for (const stop of stops) if (stop) resize.observe(stop);
    return () => resize.disconnect();
  }, [track, asked, answered]);

  return threads;
}
