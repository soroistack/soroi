// Three rising bars and a live dot: many apps, one look.
export function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-6" aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <rect x="7" y="17" width="4" height="8" rx="2" className="fill-accent" />
      <rect
        x="14"
        y="12"
        width="4"
        height="13"
        rx="2"
        className="fill-accent"
      />
      <rect
        x="21"
        y="15"
        width="4"
        height="10"
        rx="2"
        className="fill-accent"
      />
      <circle cx="23" cy="8.5" r="2.5" className="fill-accent" />
    </svg>
  );
}
