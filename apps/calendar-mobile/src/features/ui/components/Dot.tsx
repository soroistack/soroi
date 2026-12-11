import type { ColorValue } from "react-native";
import { View } from "react-native";

export function Dot({ color }: { color: ColorValue }) {
  return (
    <View
      style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }}
    />
  );
}
