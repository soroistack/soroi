import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-raised text-fg-muted",
  accent: "bg-accent/12 text-accent-fg",
  danger: "bg-danger/12 text-danger",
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
      className={`rounded-chip inline-flex h-6 shrink-0 items-center gap-1.5 px-2 text-xs font-medium whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
