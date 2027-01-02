// A route as the map draws it. `shown` is the share of its length that is already drawn.
export function RouteLine({
  d,
  other = false,
  shown = 1,
  hidden = false,
  ms = 700,
}: {
  d: string;
  // An alternative, in the lighter blue.
  other?: boolean;
  shown?: number;
  hidden?: boolean;
  ms?: number;
}) {
  const style = {
    strokeDashoffset: 1 - shown,
    transitionDuration: `${ms}ms, 300ms`,
  };
  return (
    <g
      className="map-route"
      data-other={other || undefined}
      data-hidden={hidden || shown === 0 || undefined}
    >
      <path d={d} pathLength={1} style={style} />
      <path d={d} pathLength={1} style={style} />
    </g>
  );
}
