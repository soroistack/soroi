import { cn } from "~/ui/class-names";

// A kura: a storehouse with a heavy roof and one locked door.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <path
        d="M6 13.5 16 7l10 6.5M9.5 12v12.5h13V12"
        fill="none"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-accent"
      />
      <circle cx="16" cy="17.5" r="1.8" className="fill-accent" />
      <path
        d="M16 19v2.5"
        strokeWidth="1.8"
        strokeLinecap="round"
        className="stroke-accent"
      />
    </svg>
  );
}
