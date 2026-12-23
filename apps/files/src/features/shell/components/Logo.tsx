import { cn } from "@soroi/ui";

// An open folder with a sheet sticking out of it.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <path
        d="M10.5 11.5V8.5a1.5 1.5 0 0 1 1.5-1.5h8l3.5 3.5v4"
        fill="none"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeOpacity=".5"
        className="stroke-accent"
      />
      <path
        d="M6 12.5a1.5 1.5 0 0 1 1.5-1.5h5.2l2 2.2h9.8a1.5 1.5 0 0 1 1.5 1.5v8.8a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 6 23.5z"
        fill="none"
        strokeWidth="2"
        strokeLinejoin="round"
        className="stroke-accent"
      />
      <path
        d="M10.5 19.5h6"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeOpacity=".6"
        className="stroke-accent"
      />
    </svg>
  );
}
