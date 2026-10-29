import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";

type GlassPanelProps = ComponentProps<"div"> & {
  // Reticle corner ticks. Use on the one panel per page that matters most.
  brackets?: boolean;
};

export function GlassPanel({
  brackets = false,
  className,
  ...props
}: GlassPanelProps) {
  return (
    <div
      className={cn("glass rounded-panel", brackets && "reticle", className)}
      {...props}
    />
  );
}
