import { cn } from "~/ui/class-names";

// A dashed mould with a solid part in it: a component pulled out of a design.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <rect
        x="7"
        y="7"
        width="18"
        height="18"
        rx="2"
        fill="none"
        strokeWidth="2"
        strokeDasharray="4 3"
        className="stroke-canvas"
      />
      <rect
        x="11"
        y="11"
        width="10"
        height="10"
        rx="1.5"
        className="fill-accent"
      />
    </svg>
  );
}
