import { cn } from "~/ui/class-names";

// A page with a folded corner. The dot at the end of the last line is a link to another page.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <path
        d="M8.5 6.5h10l5 5v14h-15z"
        fill="none"
        strokeWidth="2"
        strokeLinejoin="round"
        className="stroke-accent"
      />
      <path
        d="M18.5 6.5v5h5"
        fill="none"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeOpacity=".5"
        className="stroke-accent"
      />
      <path
        d="M12 15.5h7"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-accent"
      />
      <path
        d="M12 20h3.5"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity=".55"
        className="stroke-accent"
      />
      <circle cx="19" cy="20" r="2" className="fill-accent" />
    </svg>
  );
}
