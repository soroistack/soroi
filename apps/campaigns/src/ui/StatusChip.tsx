import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

const TONES = {
  quiet: "bg-raised text-fg-muted",
  active: "bg-accent/15 text-accent",
  good: "bg-add-bg text-add",
  bad: "bg-del-bg text-del",
};
export type ChipTone = keyof typeof TONES;

export function StatusChip({
  tone,
  children,
}: {
  tone: ChipTone;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "text-caption rounded-chip inline-flex shrink-0 px-2 py-0.5 font-medium whitespace-nowrap",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}
