import { encode } from "uqr";

// Draws the QR code as one SVG path. Dark modules on white, so phone cameras read it in dark mode too.
export function QrCode({ value, label }: { value: string; label: string }) {
  const { data, size } = encode(value, { ecc: "M", border: 2 });
  const path = data
    .flatMap((row, y) =>
      row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")),
    )
    .join("");
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="rounded-control size-48 bg-white"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}
