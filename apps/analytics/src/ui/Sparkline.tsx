import { useId } from "react";

export type ChartTone = "accent" | "rise" | "fall";

const strokes: Record<ChartTone, string> = {
  accent: "stroke-accent",
  rise: "stroke-rise",
  fall: "stroke-fall",
};
const stops: Record<ChartTone, string> = {
  accent: "var(--accent)",
  rise: "var(--rise)",
  fall: "var(--fall)",
};

const W = 100;
const H = 28;

// A fixed viewBox that CSS stretches, so the first paint is final and nothing measures.
export function Sparkline({
  values,
  tone = "accent",
  label,
  className = "h-7 w-full",
}: {
  values: number[];
  tone?: ChartTone;
  label: string;
  className?: string;
}) {
  const id = useId();
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? W / (values.length - 1) : W;
  const points = values.map(
    (v, i) => [i * step, H - 2 - (v / max) * (H - 5)] as const,
  );
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join("");
  const area = `${line}L${W},${H}L0,${H}Z`;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={className}
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={stops[tone]} stopOpacity="0.22" />
          <stop offset="1" stopColor={stops[tone]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        className={strokes[tone]}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
