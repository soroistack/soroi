import { cn } from "~/ui/class-names";

interface MeterProps {
  // 0–100.
  value: number;
  label: string;
  // Flare from 80 %, danger from 95 %, unless a tone is given.
  tone?: "ion" | "flare" | "danger";
  className?: string;
}

const TONE_CLASSES = {
  ion: "bg-ion",
  flare: "bg-flare",
  danger: "bg-danger",
} as const;

// A static fill level, e.g. disk or slot use. For live progress use ProgressBar.
export function Meter({ value, label, tone, className }: MeterProps) {
  const clamped = Math.min(100, Math.max(0, value));
  const resolved =
    tone ?? (clamped >= 95 ? "danger" : clamped >= 80 ? "flare" : "ion");
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn(
        "bg-raised h-1.5 w-full overflow-hidden rounded-full",
        className,
      )}
    >
      <div
        className={cn("h-full rounded-full", TONE_CLASSES[resolved])}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
