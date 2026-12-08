import { cn } from "@soroi/ui";

// A slide on a stand, with a hand-drawn arrow on it.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <rect
        x="5.5"
        y="7.5"
        width="21"
        height="13.5"
        rx="2"
        fill="none"
        strokeWidth="2"
        className="stroke-accent"
      />
      <path
        d="M9.5 17.2c2-3.6 4.2-4.4 6.4-2.4 1.6 1.4 3 .9 4.8-1.9M18.6 12.4l2.3.2-.3 2.3"
        fill="none"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity=".6"
        className="stroke-accent"
      />
      <path
        d="M16 21v3.5M12 25h8"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-accent"
      />
    </svg>
  );
}
