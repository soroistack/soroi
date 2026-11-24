import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "ion" | "plasma" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line-strong bg-raised/60 text-fg-muted",
  accent: "border-accent/35 bg-accent/10 text-accent",
  ion: "border-ion/35 bg-ion/10 text-ion",
  plasma: "border-plasma/35 bg-plasma/10 text-plasma",
  danger: "border-danger/35 bg-danger/10 text-danger",
};

export function Badge({
  tone = "neutral",
  mono,
  children,
}: {
  tone?: BadgeTone;
  mono?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`rounded-chip inline-flex h-6 shrink-0 items-center gap-1.5 border px-2 text-xs font-medium whitespace-nowrap ${mono ? "font-mono" : ""} ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
