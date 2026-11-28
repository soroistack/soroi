import { cn } from "~/ui/class-names";

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <rect
        x="11"
        y="5"
        width="15"
        height="18"
        rx="2.5"
        fill="none"
        strokeWidth="1.5"
        className="stroke-canvas/45"
      />
      <rect
        x="6"
        y="9"
        width="15"
        height="18"
        rx="2.5"
        className="fill-canvas"
      />
      <path
        d="M9.5 14h8M9.5 22h5"
        strokeWidth="1.8"
        strokeLinecap="round"
        className="stroke-fg-subtle"
      />
      <path
        d="M9.5 18h8"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="stroke-accent"
      />
    </svg>
  );
}
