import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";
import { Text } from "react-native";

// SF Symbols on iOS, Material Symbols on Android. The text is the fallback in the Expo web test build.
const ICONS = {
  add: { ios: "plus", android: "add", text: "+" },
  back: { ios: "chevron.left", android: "chevron_left", text: "‹" },
  settings: { ios: "gearshape", android: "settings", text: "⚙" },
  check: { ios: "checkmark", android: "check", text: "✓" },
  close: { ios: "xmark", android: "close", text: "×" },
  bold: { ios: "bold", android: "format_bold", text: "B" },
  italic: { ios: "italic", android: "format_italic", text: "I" },
  alignLeft: { ios: "text.alignleft", android: "format_align_left", text: "⇤" },
  alignCenter: {
    ios: "text.aligncenter",
    android: "format_align_center",
    text: "↔",
  },
  alignRight: {
    ios: "text.alignright",
    android: "format_align_right",
    text: "⇥",
  },
  fill: { ios: "paintbrush", android: "format_color_fill", text: "▧" },
  lines: { ios: "tablecells", android: "table", text: "▦" },
  trash: { ios: "trash", android: "delete", text: "⌫" },
  clear: { ios: "eraser", android: "ink_eraser", text: "⌧" },
  down: { ios: "arrow.down", android: "arrow_downward", text: "↓" },
  more: { ios: "ellipsis", android: "more_horiz", text: "…" },
  offline: { ios: "icloud.slash", android: "cloud_off", text: "⊘" },
  keyboard: { ios: "keyboard", android: "keyboard", text: "⌨" },
} as const satisfies Record<string, SymbolViewProps["name"] & { text: string }>;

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
  const { text, ...symbol } = ICONS[name];
  return (
    <SymbolView
      name={symbol}
      tintColor={color}
      size={size}
      fallback={
        <Text style={{ color, fontSize: size * 0.8, lineHeight: size }}>
          {text}
        </Text>
      }
    />
  );
}
