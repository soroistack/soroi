import { loadColor } from "~/features/home/components/stack-health";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";

interface LoadGaugeProps {
  // Null before the first report or while the server is not running.
  value: number | null;
  label: string;
  className?: string;
}

// A 270° arc that opens at the bottom.
const ARC = "M 22.4 77.6 A 38 38 0 1 1 77.6 77.6";

export function LoadGauge({ value, label, className }: LoadGaugeProps) {
  const t = useT();
  const color = loadColor(value);
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value === null ? undefined : Math.round(value)}
      className={cn("relative aspect-square", className)}
    >
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        className="size-full overflow-visible"
      >
        <path
          d={ARC}
          pathLength={100}
          fill="none"
          stroke="var(--color-line-strong)"
          strokeWidth={7}
          strokeLinecap="round"
        />
        {value === null ? null : (
          <path
            d={ARC}
            pathLength={100}
            fill="none"
            stroke={color}
            strokeWidth={7}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(1, value)} 100`}
            className="transition-[stroke-dasharray,stroke] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{ filter: `drop-shadow(0 0 ${2 + value / 14}px ${color})` }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-fg font-mono text-xl tabular-nums">
          {value === null ? "–" : `${Math.round(value)}%`}
        </span>
        <span className="text-fg-subtle text-xs">
          {t("home.loadGauge.cpu")}
        </span>
      </div>
    </div>
  );
}
