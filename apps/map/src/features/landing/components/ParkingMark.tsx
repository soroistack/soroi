export function ParkingMark({
  at: [x, y],
  selected,
  onPick,
}: {
  at: [number, number];
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      className="map-parking"
      data-selected={selected || undefined}
      onClick={onPick}
    >
      <circle r="18" className="fill-transparent" />
      <circle r={selected ? 11 : 8} />
      <text y={selected ? 4.5 : 3.5}>P</text>
    </g>
  );
}
