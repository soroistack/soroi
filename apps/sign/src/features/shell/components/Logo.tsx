import { cn } from "@soroi/ui";

// A signature on a line.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <path
        d="M7 18.5c1.6-4.2 3.6-7.6 5-7 1.5.6-1.4 7.6.2 8 1.4.4 3-4.6 4.4-4.2 1.2.4-.2 3.8 1 4.1 1 .3 2-1.6 3-1.4.9.2.7 1.6 1.6 1.7.8.1 1.6-.7 2.3-1.3"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-accent"
      />
      <path
        d="M7 24h18"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity=".5"
        className="stroke-accent"
      />
    </svg>
  );
}
