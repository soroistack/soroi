import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";

// SF Symbols on iOS, Material Symbols on Android.
const ICONS = {
  add: { ios: "plus", android: "add" },
  account: { ios: "person.crop.circle", android: "account_circle" },
  people: { ios: "person.2", android: "group" },
  activity: { ios: "clock.arrow.circlepath", android: "history" },
  payment: { ios: "arrow.left.arrow.right", android: "swap_horiz" },
  receipt: { ios: "receipt", android: "receipt_long" },
  trash: { ios: "trash", android: "delete" },
  check: { ios: "checkmark", android: "check" },
  chevron: { ios: "chevron.right", android: "chevron_right" },
  close: { ios: "xmark", android: "close" },
  agent: { ios: "sparkles", android: "smart_toy" },
  even: { ios: "checkmark.seal", android: "verified" },
  settings: { ios: "gearshape", android: "settings" },
  bank: { ios: "building.columns", android: "account_balance" },
  link: { ios: "link", android: "link" },
  copy: { ios: "doc.on.doc", android: "content_copy" },
  open: { ios: "arrow.up.right.square", android: "open_in_new" },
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
