import type { RefObject } from "react";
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
// answer goes back left to the customer.
export function useHeroThreads(
  track: RefObject<HTMLElement | null>,
  asked: boolean,
) {
  const [threads, setThreads] = useState<HeroThread[]>([]);

  // effect: only the browser knows where the messages are.
  useEffect(() => {
    const element = track.current;
    if (!element || !asked) return;
    const measure = () => {
      const find = (stop: string) =>
        element.querySelector<HTMLElement>(`[data-stop="${stop}"]`);
      const stops = [
        find("question"),
        find("row"),
        element.querySelector<HTMLElement>(
          '[data-stop="answer"] .rounded-panel',
        ),
        find("mail"),
      ].map((stop) => stop && place(stop, element));
      const [question, row, answer, mail] = stops;
      if (!question || !row || !answer || !mail) return;
      const y1 = question.top + question.height / 2;
      const y2 = row.top + 42;
      const bend = (row.left - question.right) * 0.55;
      const x3 = answer.left + 44;
      const y4 = Math.min(
        Math.max(mail.top + 44, answer.bottom + 24),
        mail.bottom - 24,
      );
      const back = (x3 - mail.right) * 0.5;
      setThreads([
        {
          id: "question",
          d: `M${question.right} ${y1}C${question.right + bend} ${y1} ${row.left - bend} ${y2} ${row.left} ${y2}`,
          end: [row.left, y2],
        },
        {
          id: "answer",
          d: `M${x3} ${answer.bottom}C${x3} ${y4} ${x3 - back} ${y4} ${mail.right} ${y4}`,
          end: [mail.right, y4],
        },
      ]);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    for (const stop of element.querySelectorAll("[data-stop]"))
      resize.observe(stop);
    return () => resize.disconnect();
  }, [track, asked]);

  return threads;
}
