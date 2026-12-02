import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";

const TONES = {
  neutral: "border-line-strong bg-raised/60 text-fg-muted",
  accent: "border-accent/30 bg-accent/10 text-accent",
  branch: "border-plasma/35 bg-plasma/10 text-plasma",
  danger: "border-danger/35 bg-danger/10 text-danger",
  add: "border-add/30 bg-add-bg text-add",
} as const;

type BadgeProps = ComponentProps<"span"> & {
  tone?: keyof typeof TONES;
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
        "rounded-chip text-2xs inline-flex h-5 items-center gap-1 border px-1.5 font-medium whitespace-nowrap",
        mono && "font-mono",
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
