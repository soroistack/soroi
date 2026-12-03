import { cn } from "@soroi/ui";

// Two sheets of paper with justified lines: a document that runs over pages.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <path
        d="M11 5.5h11.5a2 2 0 0 1 2 2V22"
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity=".45"
        className="stroke-accent"
      />
      <rect
        x="7.5"
        y="8.5"
        width="14"
        height="18"
        rx="2"
        fill="none"
        strokeWidth="2"
        className="stroke-accent"
      />
      <path
        d="M11 13.5h7M11 17h7"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeOpacity=".55"
        className="stroke-accent"
      />
      <path
        d="M11 20.5h4.5"
        strokeWidth="1.8"
        strokeLinecap="round"
        className="stroke-accent"
      />
    </svg>
  );
}
