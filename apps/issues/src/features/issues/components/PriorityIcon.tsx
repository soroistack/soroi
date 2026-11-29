// Bars like Linear: more filled bars mean higher priority. Urgent is a red square with "!".
export function PriorityIcon({
  priority,
  className = "size-3.5",
}: {
  priority: number;
  className?: string;
}) {
  if (priority === 1) {
    return (
      <svg
        viewBox="0 0 14 14"
        className={`text-danger shrink-0 ${className}`}
        aria-hidden
      >
        <rect x="1" y="1" width="12" height="12" rx="3" fill="currentColor" />
        <path
          d="M7 3.8v3.8M7 9.9v.3"
          stroke="var(--canvas)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (priority === 0) {
    return (
      <svg
        viewBox="0 0 14 14"
        className={`text-fg-subtle shrink-0 ${className}`}
        aria-hidden
      >
        <path
          d="M2.5 7h1.6M6.2 7h1.6M9.9 7h1.6"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  const filled = 5 - priority;
  return (
    <svg
      viewBox="0 0 14 14"
      className={`text-fg-muted shrink-0 ${className}`}
      aria-hidden
    >
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={2 + i * 3.6}
          y={9 - i * 3}
          width="2.4"
          height={3 + i * 3}
          rx="0.8"
          fill="currentColor"
          opacity={i < filled ? 1 : 0.3}
        />
      ))}
    </svg>
  );
}
