const VISITORS = 9;

// The thread from the shared link to the end of the line, and the visitors that follow it.
export function VisitThread({
  path,
  drawn,
  arriving,
}: {
  path: { d: string; x2: number; y2: number };
  drawn: boolean;
  arriving: boolean;
}) {
  return (
    <svg
      aria-hidden
      data-drawn={drawn || undefined}
      className="analytics-visits"
    >
      <path d={path.d} pathLength={1} />
      <circle cx={path.x2} cy={path.y2} r="5" />
      {arriving
        ? Array.from({ length: VISITORS }, (_, i) => (
            <circle
              key={i}
              r="4"
              className="analytics-visitor"
              style={{
                offsetPath: `path("${path.d}")`,
                animationDelay: `${i * 130}ms`,
              }}
            />
          ))
        : null}
    </svg>
  );
}
