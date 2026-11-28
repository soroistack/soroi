import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";

// Its direct children enter one after another as the block scrolls into view (CSS only).
export function Reveal({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("reveal", className)} {...props} />;
}
