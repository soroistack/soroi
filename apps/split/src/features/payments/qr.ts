import { encode } from "uqr";

// A QR code as one SVG path in module units, so the web and the phone draw it the same way.
// The caller adds the quiet zone around it.
export function qrPath(text: string) {
  const qr = encode(text, { ecc: "M", border: 0 });
  let path = "";
  qr.data.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x += 1;
        continue;
      }
      const start = x;
      while (row[x]) x += 1;
      path += `M${start} ${y}h${x - start}v1h${start - x}z`;
    }
  });
  return { size: qr.size, path };
}
