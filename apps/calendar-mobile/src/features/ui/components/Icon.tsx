import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";

// SF Symbols on iOS, Material Symbols on Android.
const ICONS = {
  add: { ios: "plus", android: "add" },
  back: { ios: "chevron.left", android: "chevron_left" },
  forward: { ios: "chevron.right", android: "chevron_right" },
  calendars: { ios: "square.stack", android: "calendar_view_month" },
  settings: { ios: "gearshape", android: "settings" },
  place: { ios: "mappin.and.ellipse", android: "location_on" },
  repeat: { ios: "repeat", android: "repeat" },
  notes: { ios: "text.alignleft", android: "notes" },
  birthday: { ios: "gift", android: "cake" },
  holiday: { ios: "flag", android: "flag" },
  task: { ios: "circle", android: "radio_button_unchecked" },
  taskDone: { ios: "checkmark.circle.fill", android: "check_circle" },
  check: { ios: "square", android: "check_box_outline_blank" },
  checkDone: { ios: "checkmark.square.fill", android: "check_box" },
  page: { ios: "doc.text", android: "description" },
  lock: { ios: "lock", android: "lock" },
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
