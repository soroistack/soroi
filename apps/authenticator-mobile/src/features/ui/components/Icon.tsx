import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";

// SF Symbols on iOS, Material Symbols on Android.
const ICONS = {
  add: { ios: "plus", android: "add" },
  check: { ios: "checkmark", android: "check" },
  close: { ios: "xmark", android: "close" },
  copy: { ios: "doc.on.doc", android: "content_copy" },
  scan: { ios: "qrcode.viewfinder", android: "qr_code_scanner" },
  search: { ios: "magnifyingglass", android: "search" },
  trash: { ios: "trash", android: "delete" },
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
