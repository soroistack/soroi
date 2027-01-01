export function StartMark({ at: [x, y] }: { at: [number, number] }) {
  return <circle cx={x} cy={y} r="6" className="map-start" />;
}
