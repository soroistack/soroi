import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "rise" | "fall";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line-strong bg-raised/60 text-fg-muted",
  accent: "border-accent/35 bg-accent/10 text-accent",
  rise: "border-rise/35 bg-rise/10 text-rise",
  fall: "border-fall/35 bg-fall/10 text-fall",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`rounded-chip inline-flex h-6 shrink-0 items-center gap-1.5 border px-2 text-xs font-medium whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
