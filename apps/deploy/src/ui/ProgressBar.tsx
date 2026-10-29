import { motion } from "motion/react";
import { cn } from "~/ui/class-names";
import { spring } from "~/ui/motion-presets";

const TONES = {
  ion: "bg-ion shadow-[0_0_12px_var(--color-ion)]",
  flare: "bg-flare shadow-[0_0_12px_var(--color-flare)]",
  plasma: "bg-plasma shadow-[0_0_12px_var(--color-plasma)]",
  danger: "bg-danger",
} as const;

interface ProgressBarProps {
  // 0–100. Leave undefined while the action has no progress yet.
  value?: number;
  tone?: keyof typeof TONES;
  label: string;
  showValue?: boolean;
  className?: string;
}

export function ProgressBar({
  value,
  tone = "ion",
  label,
  showValue = false,
  className,
}: ProgressBarProps) {
  const clamped =
    value === undefined ? undefined : Math.min(100, Math.max(0, value));

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {showValue ? (
        <div className="text-fg-muted flex items-baseline justify-between text-xs">
          <span>{label}</span>
          <span className="font-mono tabular-nums">
            {clamped === undefined ? "…" : `${Math.round(clamped)}%`}
          </span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className="bg-raised relative h-1.5 overflow-hidden rounded-full"
      >
        {clamped === undefined ? (
          <div
            className={cn(
              "progress-beam absolute inset-y-0 w-1/3 rounded-full",
              TONES[tone],
            )}
          />
        ) : (
          <motion.div
            className={cn(
              "absolute inset-y-0 left-0 w-full origin-left rounded-full",
              TONES[tone],
            )}
            initial={false}
            animate={{ scaleX: clamped / 100 }}
            transition={spring.soft}
          />
        )}
      </div>
    </div>
  );
}
