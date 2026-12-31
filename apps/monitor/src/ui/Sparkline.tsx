import { cn } from "~/ui/class-names";

export function Sparkline({
  values,
  className,
  label,
}: {
  values: number[];
  className?: string;
  label: string;
}) {
  const max = Math.max(1, ...values);
  const width = values.length * 4;
  return (
    <svg
      viewBox={`0 0 ${width} 24`}
      preserveAspectRatio="none"
      className={cn("h-6 w-24", className)}
      role="img"
      aria-label={label}
    >
      {values.map((value, index) => {
        const height = value === 0 ? 1 : Math.max(2, (value / max) * 24);
        return (
          <rect
            key={index}
            x={index * 4}
            y={24 - height}
            width={3}
            height={height}
            rx={0.75}
            className={value === 0 ? "fill-line-strong" : "fill-fg-muted"}
          />
        );
      })}
    </svg>
  );
}
