export function Apple({
  className,
  color = "var(--apple)",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg viewBox="0 0 100 104" className={className} aria-hidden>
      <path
        d="M50 34C40 22 14 20 8 44c-6 26 12 56 27 56 6 0 9-3 15-3s9 3 15 3c15 0 33-30 27-56-6-24-32-22-42-10Z"
        fill={color}
      />
      <path
        d="M20 44c3-9 9-13 17-13"
        fill="none"
        stroke="var(--cream)"
        strokeWidth="5"
        strokeLinecap="round"
        opacity=".55"
      />
      <path
        d="M50 36c0-12 3-20 9-27"
        fill="none"
        stroke="var(--leaf)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M57 20C62 6 78 2 90 6 86 20 71 27 57 20Z" fill="var(--leaf)" />
    </svg>
  );
}
