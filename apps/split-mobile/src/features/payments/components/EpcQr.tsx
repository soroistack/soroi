import Svg, { Path } from "react-native-svg";
import { qrPath } from "~/features/payments/qr";

// Black on white with a quiet zone of four modules, as banking apps expect, also in dark mode.
export function EpcQr({ text, size = 176 }: { text: string; size?: number }) {
  const qr = qrPath(text);
  const quiet = 4;
  const full = qr.size + quiet * 2;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${-quiet} ${-quiet} ${full} ${full}`}
      accessibilityLabel="QR code for a bank transfer"
      style={{ backgroundColor: "#ffffff", borderRadius: 8 }}
    >
      <Path d={qr.path} fill="#000000" />
    </Svg>
  );
}
