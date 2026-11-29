import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line-strong bg-raised/60 text-fg-muted",
  accent: "border-accent/40 bg-accent/12 text-accent-fg",
  danger: "border-danger/35 bg-danger/10 text-danger",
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
