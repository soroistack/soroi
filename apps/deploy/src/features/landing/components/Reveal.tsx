import type { ComponentProps } from "react";
import { useRef } from "react";
import { useReveal } from "~/features/landing/use-reveal";
import { cn } from "~/ui/class-names";

// Its direct children enter one after another when the block scrolls into view.
export function Reveal({ className, ...props }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  useReveal(ref);
  return <div ref={ref} className={cn("reveal", className)} {...props} />;
}
