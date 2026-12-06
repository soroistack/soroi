import { useMemo } from "react";
import { create } from "qrcode";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { qrColors, radius } from "~/features/theme/theme";

/** A QR code drawn as one SVG path. Dark modules on a light square in both themes, so every camera reads it. */
export function PairQr({
  value,
  size = 232,
}: {
  value: string;
  size?: number;
}) {
  const { path, count } = useMemo(() => {
    const qr = create(value, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    let d = "";
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (qr.modules.get(x, y)) d += `M${x} ${y}h1v1h-1z`;
      }
    }
    return { path: d, count: n };
  }, [value]);
  const quiet = 2;
  return (
    <View style={[styles.frame, { width: size, height: size }]}>
      <Svg
        width={size - 24}
        height={size - 24}
        viewBox={`${-quiet} ${-quiet} ${count + quiet * 2} ${count + quiet * 2}`}
      >
        <Path d={path} fill={qrColors.ink} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: qrColors.paper,
    borderRadius: radius.panel,
    alignItems: "center",
    justifyContent: "center",
  },
});
