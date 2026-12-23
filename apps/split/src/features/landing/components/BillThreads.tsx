import type { RefObject } from "react";
import { useBillThreads } from "~/features/landing/use-bill-threads";

export function BillThreads({
  stage,
  to,
}: {
  stage: RefObject<HTMLElement | null>;
  to: string[];
}) {
  const threads = useBillThreads(stage);
  return (
    <svg aria-hidden className="trail-threads split-threads">
      {threads.map(({ personId, d, end }) => (
        <g key={personId} data-drawn={to.includes(personId) || undefined}>
          <path d={d} pathLength={1} />
          <circle cx={end[0]} cy={end[1]} r="5" />
        </g>
      ))}
    </svg>
  );
}
