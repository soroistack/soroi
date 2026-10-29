import type { ComponentProps } from "react";
import type { StatusTone } from "~/ui/resource-status";
import { cn } from "~/ui/class-names";

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: "border-line-strong bg-raised/60 text-fg-muted",
  ion: "border-ion/30 bg-ion/10 text-ion",
  flare: "border-flare/30 bg-flare/10 text-flare",
  plasma: "border-plasma/35 bg-plasma/10 text-plasma",
  danger: "border-danger/35 bg-danger/10 text-danger",
};

type BadgeProps = ComponentProps<"span"> & {
  tone?: StatusTone;
  mono?: boolean;
};

export function Badge({
  tone = "neutral",
  mono = false,
  className,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "rounded-chip inline-flex h-6 items-center gap-1.5 border px-2 text-xs font-medium whitespace-nowrap",
        mono && "font-mono tracking-tight",
        TONE_CLASSES[tone],
        className,
      )}
      {...props}
    />
  );
}
