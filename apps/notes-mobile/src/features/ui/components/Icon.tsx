import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";

// SF Symbols on iOS, Material Symbols on Android.
const ICONS = {
  add: { ios: "square.and.pencil", android: "edit_square" },
  settings: { ios: "gearshape", android: "settings" },
  trash: { ios: "trash", android: "delete" },
  bold: { ios: "bold", android: "format_bold" },
  italic: { ios: "italic", android: "format_italic" },
  strike: { ios: "strikethrough", android: "format_strikethrough" },
  code: { ios: "chevron.left.forwardslash.chevron.right", android: "code" },
  heading: { ios: "textformat.size", android: "format_size" },
  bullets: { ios: "list.bullet", android: "format_list_bulleted" },
  numbers: { ios: "list.number", android: "format_list_numbered" },
  checks: { ios: "checklist", android: "checklist" },
  box: { ios: "square", android: "check_box_outline_blank" },
  boxTicked: { ios: "checkmark.square.fill", android: "check_box" },
  undo: { ios: "arrow.uturn.backward", android: "undo" },
  redo: { ios: "arrow.uturn.forward", android: "redo" },
  quote: { ios: "text.quote", android: "format_quote" },
  link: { ios: "link", android: "link" },
  image: { ios: "photo", android: "image" },
  done: { ios: "keyboard.chevron.compact.down", android: "keyboard_hide" },
  cloud: { ios: "icloud", android: "cloud" },
  cloudOff: { ios: "icloud.slash", android: "cloud_off" },
  lock: { ios: "lock", android: "lock" },
  page: { ios: "doc.text", android: "description" },
  search: { ios: "magnifyingglass", android: "search" },
  clear: { ios: "xmark.circle.fill", android: "cancel" },
  calendar: { ios: "calendar", android: "calendar_today" },
  clock: { ios: "clock", android: "schedule" },
  bell: { ios: "bell", android: "notifications" },
  task: { ios: "circle", android: "radio_button_unchecked" },
  taskDone: { ios: "checkmark.circle.fill", android: "check_circle" },
  mic: { ios: "mic", android: "mic" },
  stop: { ios: "stop.fill", android: "stop" },
  close: { ios: "xmark", android: "close" },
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
