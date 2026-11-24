export function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-6" aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-fg" />
      <circle cx="11" cy="9" r="3" className="fill-accent" />
      <circle cx="11" cy="23" r="3" className="fill-accent" />
      <circle cx="22" cy="13" r="3" className="fill-accent" />
      <path
        d="M11 12v8M22 16c0 4-5 4-9 6"
        strokeWidth="2"
        fill="none"
        className="stroke-accent"
      />
    </svg>
  );
}
