import { qrPath } from "~/features/payments/qr";

// Black on white with a quiet zone of four modules, as banking apps expect, also in dark mode.
export function EpcQr({ text }: { text: string }) {
  const { size, path } = qrPath(text);
  const quiet = 4;
  const full = size + quiet * 2;
  return (
    <svg
      viewBox={`${-quiet} ${-quiet} ${full} ${full}`}
      role="img"
      aria-label="QR code for a bank transfer"
      className="rounded-control size-44 shrink-0 bg-white"
    >
      <path d={path} fill="#000" shapeRendering="crispEdges" />
    </svg>
  );
}
