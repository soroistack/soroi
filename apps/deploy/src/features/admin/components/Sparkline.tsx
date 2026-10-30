import { useId } from "react";

interface SparklineProps {
  values: readonly number[];
  label: string;
}

const WIDTH = 240;
const HEIGHT = 48;

// Hand-made SVG in a fixed viewBox, so it renders final on the server.
export function Sparkline({ values, label }: SparklineProps) {
  const gradientId = useId();
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? WIDTH / (values.length - 1) : WIDTH;
  const points = values.map((value, index) => {
    const x = index * step;
    const y = HEIGHT - 2 - (value / max) * (HEIGHT - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = points.join(" ");
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      className="h-12 w-full"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--color-ion)" stopOpacity="0.22" />
          <stop offset="100%" stopColor="var(--color-ion)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon
        points={`0,${HEIGHT} ${line} ${WIDTH},${HEIGHT}`}
        fill={`url(#${gradientId})`}
      />
      <polyline
        points={line}
        fill="none"
        stroke="var(--color-ion)"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
