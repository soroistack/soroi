import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";

// SF Symbols on iOS, Material Symbols on Android.
const ICONS = {
  add: { ios: "plus", android: "add" },
  play: { ios: "play.fill", android: "play_arrow" },
  stop: { ios: "stop.fill", android: "stop" },
  week: { ios: "calendar", android: "calendar_month" },
  questions: { ios: "bubble.left.and.bubble.right", android: "forum" },
  settings: { ios: "gearshape", android: "settings" },
  back: { ios: "chevron.left", android: "chevron_left" },
  forward: { ios: "chevron.right", android: "chevron_right" },
  check: { ios: "checkmark", android: "check" },
  offline: { ios: "icloud.slash", android: "cloud_off" },
  lock: { ios: "lock", android: "lock" },
  close: { ios: "xmark", android: "close" },
  send: { ios: "arrow.up", android: "arrow_upward" },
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
