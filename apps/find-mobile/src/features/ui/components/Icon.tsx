import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";

// SF Symbols on iOS, Material Symbols on Android.
const ICONS = {
  people: { ios: "person.2", android: "group" },
  settings: { ios: "gearshape", android: "settings" },
  share: { ios: "square.and.arrow.up", android: "share" },
  close: { ios: "xmark", android: "close" },
  location: { ios: "location", android: "near_me" },
  battery: { ios: "battery.50", android: "battery_5_bar" },
} as const satisfies Record<string, SymbolViewProps["name"]>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  color,
  size = 22,
}: {
  name: IconName;
  color: ColorValue;
  size?: number;
}) {
  return <SymbolView name={ICONS[name]} tintColor={color} size={size} />;
}
