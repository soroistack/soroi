import type { KeyboardEvent, PointerEvent } from "react";
import { useState } from "react";
import { Panel } from "~/features/issues/components/Panel";
import { formatTime } from "~/ui/format-time";

const SIZE_LABELS: Record<number, string> = {
  60_000: "minute",
  300_000: "5 minutes",
  900_000: "15 minutes",
  1_800_000: "30 minutes",
  3_600_000: "hour",
  10_800_000: "3 hours",
  21_600_000: "6 hours",
  43_200_000: "12 hours",
  86_400_000: "day",
  604_800_000: "week",
  2_592_000_000: "30 days",
};

const WIDTH = 600;
const HEIGHT = 120;

export function EventsChart({
  timeline,
  now,
}: {
  timeline: { size: number; values: number[] };
  now: Date;
}) {
  const [active, setActive] = useState<number | null>(null);
  const { size, values } = timeline;
  const last = values.length - 1;
  const max = Math.max(1, ...values);
  const unit = SIZE_LABELS[size] ?? "bucket";
  const x = (index: number) => (index / last) * WIDTH;
  const y = (value: number) => HEIGHT - 1 - (value / max) * (HEIGHT - 3);
  const line = values
    .map((value, index) => `${index === 0 ? "M" : "L"}${x(index)},${y(value)}`)
    .join(" ");
  const start = new Date(now.getTime() - (last + 1) * size);
  const count = active === null ? 0 : (values[active] ?? 0);
  const bucketEnd = (index: number) =>
    new Date(now.getTime() - (last - index) * size);

  function pick(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setActive(Math.min(last, Math.max(0, Math.round(ratio * last))));
  }

  function step(event: KeyboardEvent<HTMLDivElement>) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    setActive((current) =>
      Math.min(last, Math.max(0, (current ?? last) + move)),
    );
  }

  return (
    <Panel title="Events" aside={`peak ${max} per ${unit}`}>
      <div
        className="relative h-32 touch-none outline-none"
        tabIndex={0}
        role="img"
        aria-label={`Events per ${unit} since ${formatTime(start)}, peak ${max}`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive(last)}
        onBlur={() => setActive(null)}
        onKeyDown={step}
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="size-full overflow-visible"
          aria-hidden
        >
          <line
            x1={0}
            x2={WIDTH}
            y1={HEIGHT - 0.5}
            y2={HEIGHT - 0.5}
            className="stroke-line-strong"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`${line} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z`}
            className="fill-danger/10"
          />
          <path
            d={line}
            fill="none"
            strokeWidth={2}
            strokeLinejoin="round"
            className="stroke-danger"
            vectorEffect="non-scaling-stroke"
          />
          {active === null ? null : (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={0}
              y2={HEIGHT}
              className="stroke-fg-subtle"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {active === null ? null : (
          <>
            <span
              className="bg-danger ring-canvas pointer-events-none absolute size-2 -translate-1/2 rounded-full ring-2"
              style={{
                left: `${(x(active) / WIDTH) * 100}%`,
                top: `${(y(count) / HEIGHT) * 100}%`,
              }}
            />
            <div
              className="bg-raised rounded-control shadow-menu text-caption pointer-events-none absolute -top-2 flex flex-col px-2.5 py-1.5 whitespace-nowrap"
              style={{
                left: `${(active / last) * 100}%`,
                transform: `translate(-${(active / last) * 100}%, -100%)`,
              }}
            >
              <span className="text-fg font-mono font-medium tabular-nums">
                {count} {count === 1 ? "event" : "events"}
              </span>
              <span className="text-fg-subtle">
                {active === last
                  ? `in the last ${unit}`
                  : `in the ${unit} to ${formatTime(bucketEnd(active))}`}
              </span>
            </div>
          </>
        )}
      </div>
      <div className="text-2xs text-fg-subtle flex justify-between">
        <span>{formatTime(start)}</span>
        <span>now</span>
      </div>
    </Panel>
  );
}
