// The pin of map-controller.ts, with its tip at the place.
export function PinMark({
  at: [x, y],
  hidden = false,
}: {
  at: [number, number];
  hidden?: boolean;
}) {
  return (
    <g transform={`translate(${x - 15} ${y - 38})`}>
      <g className="map-pin" data-hidden={hidden || undefined}>
        <path d="M15 38S3 24 3 14.5a12 12 0 0 1 24 0C27 24 15 38 15 38Z" />
        <circle cx="15" cy="14.5" r="4.5" />
      </g>
    </g>
  );
}
